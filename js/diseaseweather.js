/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner: greenhouse disease-weather rules (#637, #349 step 2).
 * Pure rules only: no screen, no Tasks row, no saved data, no network, nothing sent to a controller.
 *
 * Uses dewPoint() and vpd() from js/climate.js (never a second copy of Tetens/Magnus math) and reads standing
 * crops in a covered house through js/farmcore.js (units / houseIds). Accepts hourly reading shapes from
 * js/houses.js (/houses/hours and day().points) as well as timestamped logs from js/climate.js.
 *
 * Every threshold is a named setting with its source beside it, and NONE is final (final: false): all figures
 * are counted against last year's kept controller logs (three methods side by side: RH >= 85% for 4 h,
 * RH >= 90% for 4 h, and the Section 2 estimated-wetness rule) before any screen uses them (owner, Dec 11).
 * No product and no spray are ever named. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const C = node ? require('./climate.js') : root.LRFClimate;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  if (!C || !F) {
    throw Error('diseaseweather needs js/climate.js and js/farmcore.js loaded first.');
  }

  const HOUR_MS = 3600000;
  const EPS = 1e-9;
  const DEFAULT_TIME_ZONE = 'America/New_York';
  const METHODS = ['rh85_4h', 'rh90_4h', 'wet_hours'];
  const TRACKED_CROPS = ['tomato', 'cucumber', 'lettuce', 'basil'];
  const FAST_WET_CROPS = ['cucumber', 'lettuce', 'basil'];

  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round = (v, places = 1) => {
    const n = Number(v.toFixed(places));
    return Object.is(n, -0) ? 0 : n;
  };
  const pad2 = n => String(n).padStart(2, '0');

  /* ---------- Verified sources from #349 Step 1 (Parts 1 & 2, Dec 17, 2026) ---------- */
  const SOURCES = {
    ownerDec11: { name: 'Owner decision on #349 (Dec 11, 2026)', url: 'https://github.com/loftyendeavors/little-river-planner/issues/349' },
    umnGrayMold: { name: 'UMN Extension — Gray mold on tomatoes', url: 'https://extension.umn.edu/disease-management/gray-mold-tomatoes' },
    umnLeafMold: { name: 'UMN Extension — Tomato leaf mold', url: 'https://extension.umn.edu/disease-management/tomato-leaf-mold' },
    osuGrayMold: { name: 'OSU High Tunnel — Botrytis grey mold', url: 'https://u.osu.edu/hightunneldiseasefacts/tomato-diseases/botrytis-grey-mold/advanced/' },
    uconnTomatoGrayMold: { name: 'UConn IPM — Tomato gray mold', url: 'https://ipm.cahnr.uconn.edu/tomato-gray-mold/' },
    uconnGeneralBotrytis: { name: 'UConn IPM — Botrytis blight on greenhouse crops', url: 'https://ipm.cahnr.uconn.edu/botrytis-blight-on-greenhouse-crops/' },
    uconnHumidity: { name: 'UConn IPM — Reduce greenhouse humidity', url: 'https://ipm.cahnr.uconn.edu/reduce-greenhouse-humidity/' },
    uconnBasilDm: { name: 'UConn IPM — Downy mildew on basil in the greenhouse', url: 'https://ipm.cahnr.uconn.edu/downy-mildew-on-basil-in-the-greenhouse/' },
    ucipmTomatoGrayMold: { name: 'UC IPM — Tomato gray mold', url: 'https://ipm.ucanr.edu/agriculture/tomato/gray-mold/' },
    ucipmBotrytis: { name: 'UC IPM — Botrytis blight or gray mold', url: 'https://ipm.ucanr.edu/home-and-landscape/botrytis-blight-or-gray-mold/' },
    ucipmLettuceModel: { name: 'UC IPM — Lettuce downy mildew (Scherm & van Bruggen model)', url: 'https://ipm.ucanr.edu/DISEASE/DATABASE/lettucedowny.html' },
    ucipmLettuceDm: { name: 'UC IPM — Lettuce downy mildew', url: 'https://ipm.ucanr.edu/agriculture/lettuce/downy-mildew/' },
    ucipmLettuceBotrytis: { name: 'UC IPM — Lettuce Botrytis crown rot', url: 'https://ipm.ucanr.edu/agriculture/lettuce/botrytis-crown-rot/' },
    ncsuTomatoFoliar: { name: 'NC State Extension — Foliar fungal diseases on high tunnel and greenhouse tomatoes', url: 'https://content.ces.ncsu.edu/foliar-fungal-diseases-on-high-tunnel-and-greenhouse-tomatoes' },
    ncsuCucurbitDm: { name: 'NC State Extension — Cucurbit downy mildew', url: 'https://content.ces.ncsu.edu/cucurbit-downy-mildew' },
    inraeTomatoBotrytis: { name: 'INRAE Ephytia — Tomato Botrytis cinerea', url: 'https://ephytia.inrae.fr/en/C/5176/Tomato-Biology-epidemiology' },
    inraeTomatoLeafMold: { name: 'INRAE Ephytia — Tomato Passalora fulva', url: 'https://ephytia.inrae.fr/en/C/5211/Tomato-Biology-epidemiology' },
    inraeCucurbitDm: { name: 'INRAE Ephytia — Cucurbit Pseudoperonospora cubensis', url: 'https://ephytia.inrae.fr/en/C/8085/Zucchini-squash-Biology-epidemiology' },
    inraePowderyMildew: { name: 'INRAE Ephytia — Cucurbit powdery mildew', url: 'https://ephytia.inrae.fr/en/C/7935/Melon-Biology-epidemiology' },
    inraeLettuceDm: { name: 'INRAE Ephytia — Salads Bremia lactucae', url: 'https://ephytia.inrae.fr/en/C/5843/Salads-Biology-epidemiology' },
    inraeLettuceBotrytis: { name: 'INRAE Ephytia — Salads Botrytis cinerea', url: 'https://ephytia.inrae.fr/en/C/5412/Salads-Botrytis-cinerea-gray-mold' },
    oneill1997: { name: "O'Neill, Shtienberg & Elad (1997) — Plant Disease", url: 'https://pubmed.ncbi.nlm.nih.gov/30870943/' },
    illinoisRpd941: { name: 'University of Illinois RPD 941 — Tomato leaf mold', url: 'http://extension.cropsciences.illinois.edu/fruitveg/pdfs/941.pdf' },
    illinoisRpd925: { name: 'University of Illinois RPD 925 — Powdery mildew of cucurbits', url: 'http://ipm.illinois.edu/diseases/series900/rpd925/' },
    cornellLeafMold: { name: 'Cornell Vegetables — Tomato leaf mold', url: 'https://www.vegetables.cornell.edu/pest-management/disease-factsheets/tomato-leaf-mold/' },
    cornellCucurbitDm: { name: 'Cornell Vegetables — Cucurbit downy mildew', url: 'https://www.vegetables.cornell.edu/crops/cucurbits/downy-mildew/' },
    cornellCucurbitPm: { name: 'Cornell Vegetables — Cucurbit powdery mildew', url: 'https://www.vegetables.cornell.edu/pest-management/disease-factsheets/cucurbit-powdery-mildew/' },
    cornellGhGuidelines: { name: 'Cornell Greenhouse Guidelines — Disease management', url: 'https://greenhouse.cornell.edu/pests-diseases/guidelines/cornell-pesticide-guidelines-supplemental-information-diseases/' },
    ontarioCucurbitDm: { name: 'Ontario OMAFA — Downy mildew on cucurbits', url: 'https://www.ontario.ca/page/downy-mildew-cucurbits' },
    neufeldOjiambo2012: { name: 'Neufeld & Ojiambo (2012) — Phytopathology', url: 'https://pubmed.ncbi.nlm.nih.gov/30727141/' },
    son2025: { name: 'Son et al. (2025) — Greenhouse cucumber powdery mildew model', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12146626/' },
    fall2015: { name: 'Fall et al. (2015) — Bremia lactucae airborne inoculum', url: 'https://pubmed.ncbi.nlm.nih.gov/30690977/' },
    fall2016: { name: 'Fall et al. (2016) — BREMCAST lettuce downy mildew', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4783011/' },
    su2004: { name: 'Su et al. (2004) — Bremia lactucae sporulation and air speed', url: 'https://pubmed.ncbi.nlm.nih.gov/18944116/' },
    umassHumidity: { name: 'UMass Extension — Reducing humidity in the greenhouse', url: 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/reducing-humidity-in-greenhouse' },
    umassLettuceDm: { name: 'UMass Extension — Lettuce downy mildew', url: 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/lettuce-downy-mildew' },
    umassVegNotes2026: { name: 'UMass Vegetable Notes Vol. 38-1 (Jan 2026)', url: 'https://www.umass.edu/agriculture-food-environment/vegetable/newsletters/vegetable-notes/vegetable-notes-2026-vol-381' },
    umassBasilDm: { name: 'UMass Extension — Downy mildew of basil', url: 'https://www.umass.edu/agriculture-food-environment/greenhouse-floriculture/fact-sheets/downy-mildew-of-basil' },
    cohenBenNaim2016: { name: 'Cohen & Ben-Naim (2016) — Nocturnal fanning against basil downy mildew', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4865134/' },
    sharabani1999: { name: 'Sharabani et al. (1999) — Basil stem cut Botrytis susceptibility', url: 'https://pubmed.ncbi.nlm.nih.gov/30849832/' },
    fao56Ch3: { name: 'FAO Irrigation and Drainage Paper 56, Chapter 3 (Eq. 11)', url: 'https://www.fao.org/4/x0490e/x0490e07.htm' },
    parkPark2011: { name: 'Park & Park (2011) — Greenhouse sunrise condensation and dew point', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3231320/' },
    lawrence2005: { name: 'Lawrence (2005) — BAMS dew point and RH relation', url: 'https://journals.ametsoc.org/view/journals/bams/86/2/bams-86-2-225.xml' },
    msuVpd: { name: 'MSU Extension — Vapor pressure deficit in greenhouses', url: 'https://www.canr.msu.edu/news/why_should_greenhouse_growers_pay_attention_to_vapor_pressure_deficit_and_n' },
    msuTempVar: { name: 'MSU Extension — Temperature variation within a greenhouse', url: 'https://www.canr.msu.edu/news/temperature_variation_within_a_greenhouse' },
    both2015: { name: 'Both et al. (2015) — Guidelines for measuring greenhouse environments', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4567830/' },
    blanchard2012: { name: 'Blanchard et al. (2012) — HortScience shoot-tip energy balance', url: 'https://journals.ashs.org/view/journals/hortsci/47/4/article-p483.xml' },
    vanWestreenen2020: { name: 'van Westreenen et al. (2020) — Canopy humidity gradients', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7259515/' },
    montross2006: { name: 'Montross et al. (2006) — Leaf wetness evaporation lag and RH sensor accuracy', url: 'https://uknowledge.uky.edu/cgi/viewcontent.cgi?article=1091&context=bae_facpub' },
    kim2010: { name: 'Kim et al. (2010) — Empirical leaf wetness model error bounds', url: 'https://dr.lib.iastate.edu/bitstreams/8921ca01-ee1f-4f8c-bd4a-74c6964f557d/download' },
    chenChen2018: { name: 'Chen & Chen (2018) — Capacitive RH sensor uncertainty near saturation', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5855354/' },
    ukPpfsGh01: { name: 'University of Kentucky PPFS-GH-01 — Greenhouse humidity and airflow', url: 'https://plantpathology.mgcafe.uky.edu/files/ppfs-gh-01.pdf' },
    housesContract: { name: 'js/houses.js & js/climate.js — Controller reading contract', url: 'https://github.com/loftyendeavors/little-river-planner/issues/505' }
  };

  function setting(value, unit, kind, source, note, extra) {
    const out = { value, unit, final: false, kind, source: Array.isArray(source) ? source : [source], note };
    if (extra) {
      for (const [k, v] of Object.entries(extra)) {
        out[k] = v;
      }
    }
    return out;
  }

  /* ---------- Named settings (none is buried in code; none is final) ---------- */
  const SETTINGS = {
    leafOffsets: {
      doublePolyHaf: {
        duskF: setting(1.5, '°F', 'starting', ['blanchard2012', 'vanWestreenen2020'], 'Starting dusk leaf-to-air offset for twin-wall poly with continuous HAF (sunset to sunset + 2 h); tune against logs.'),
        nightF: setting(2.0, '°F', 'starting', ['blanchard2012', 'umassHumidity', 'msuTempVar'], 'Starting night leaf-to-air offset for twin-wall poly with continuous HAF; crosses dew point near 93.1% RH at 60 °F.'),
        sunriseWarmingF: setting(3.0, '°F', 'starting', ['parkPark2011', 'montross2006', 'blanchard2012'], 'Starting sunrise thermal-lag offset when air warms >= 3.0 °F/h in twin-wall poly with HAF.'),
        sunriseFlatF: setting(2.0, '°F', 'starting', ['parkPark2011', 'blanchard2012'], 'Starting sunrise offset on a flat or cloudy morning (< 3.0 °F/h rise) in twin-wall poly with HAF.'),
        dayF: setting(0.0, '°F', 'starting', ['blanchard2012'], 'Daytime offset after sunrise window when sun warms upper leaves to or above air temperature.')
      },
      singleGlass: {
        duskF: setting(2.5, '°F', 'starting', ['blanchard2012', 'umassHumidity'], 'Starting dusk leaf-to-air offset for single glass or no-HAF house.'),
        nightF: setting(3.5, '°F', 'starting', ['blanchard2012', 'umassHumidity', 'msuTempVar'], 'Starting night leaf-to-air offset for single glass or no-HAF house; crosses dew point near 88.2% RH at 60 °F.'),
        sunriseWarmingF: setting(4.0, '°F', 'starting', ['parkPark2011', 'montross2006', 'blanchard2012'], 'Starting sunrise thermal-lag offset when air warms >= 3.0 °F/h in single glass or no-HAF house.'),
        sunriseFlatF: setting(2.5, '°F', 'starting', ['parkPark2011', 'blanchard2012'], 'Starting sunrise offset on a flat or cloudy morning in single glass or no-HAF house.'),
        dayF: setting(0.0, '°F', 'starting', ['blanchard2012'], 'Daytime offset after sunrise window.')
      }
    },
    phases: {
      defaultSunsetHour: setting(18, 'hour', 'starting', ['ownerDec11'], 'Default equinox sunset hour (18:00) when no explicit sunset or latitude is supplied.'),
      defaultSunriseHour: setting(6, 'hour', 'starting', ['ownerDec11'], 'Default equinox sunrise hour (06:00) when no explicit sunrise or latitude is supplied.'),
      duskWindowHours: setting(2, 'hours', 'starting', ['blanchard2012', 'vanWestreenen2020'], 'Duration of dusk transition phase starting at sunset.'),
      sunriseWindowHours: setting(2, 'hours', 'starting', ['parkPark2011', 'montross2006'], 'Duration of sunrise warm-up lag phase starting at sunrise.'),
      sunriseWarmRateFPerHr: setting(3.0, '°F/h', 'starting', ['parkPark2011'], 'Hourly air-temperature rise at sunrise that triggers the steeper thermal-lag leaf offset.')
    },
    wetness: {
      rhErrorPct: setting(4, '% RH', 'sourced', ['montross2006', 'both2015', 'chenChen2018', 'lawrence2005'], 'Condensing-environment capacitive RH sensor uncertainty (+4% band; Montross 2006 ±4%, inside Both 2015 ±5%).'),
      saturationCapRh: setting(96, '% RH', 'starting', ['montross2006', 'chenChen2018', 'lawrence2005'], 'At or above 96% RH, field capacitive sensors cannot resolve a 1 °F leaf margin, so the hour counts as WET.'),
      wetWeight: setting(1.0, 'weight', 'starting', ['kim2010', 'montross2006'], 'Effective wet-hour weight for a nominal WET hour.'),
      maybeWeight: setting(0.5, 'weight', 'starting', ['montross2006', 'kim2010'], 'Effective wet-hour weight for a MAYBE hour inside the +4% RH sensor band.'),
      evapCarryoverHours: setting(0.5, 'hours', 'sourced', ['montross2006'], 'Residual wetness added when leaving WET directly into DRY at high RH (24–38 min measured lag at 75–90% RH).'),
      evapCarryoverMinRh: setting(85, '% RH', 'sourced', ['montross2006'], 'Minimum air RH for residual evaporation carryover after a WET hour.'),
      lowVpdKpa: setting(0.20, 'kPa', 'sourced', ['oneill1997', 'umassHumidity'], 'Low VPD threshold that slows tomato stem wound healing and boosts Botrytis sporulation.'),
      finishVpdTargetKpa: setting(0.50, 'kPa', 'sourced', ['msuVpd', 'both2015'], 'Target minimum VPD entering evening to discourage foliar disease.'),
      lastIrrigationCutoffHours: setting(3, 'hours', 'starting', ['ownerDec11', 'umassHumidity'], 'Starting default cut-off before sunset for soil-bed irrigation (no published universal soil-bed hour found).')
    },
    sensorHealth: {
      minCoverageShare: setting(0.5, 'share', 'starting', ['housesContract'], 'Minimum share of expected night hours required to call a quiet night safe rather than incomplete.'),
      silentMaxGapHours: setting(3, 'hours', 'starting', ['housesContract'], 'Consecutive missing hours treated as a sensor/controller silence gap (matches 180 min SILENT in js/houses.js).'),
      stuckHighRh: setting(99, '% RH', 'starting', ['montross2006', 'both2015', 'chenChen2018'], 'Humidity reading pinned at or above 99% RH signals a waterlogged or stuck capacitive element.'),
      stuckHighMinHours: setting(6, 'hours', 'starting', ['montross2006', 'both2015'], 'Minimum hours pinned at >= 99% RH across the night or through warming before flagging sensor stuck.'),
      stuckHighFlatSpanPct: setting(1.0, '% RH', 'starting', ['montross2006'], 'Maximum RH range across an all-night pinned-high sequence flagged as stuck.'),
      stuckHighWarmTempF: setting(70, '°F', 'starting', ['montross2006', 'both2015'], 'Warm morning/daytime air temperature where staying pinned at >= 99% RH flags a waterlogged sensor.'),
      stuckHighWarmRiseF: setting(6, '°F', 'starting', ['montross2006', 'lawrence2005'], 'Air temperature rise while RH stays pinned >= 99% that indicates a stuck sensor rather than real saturation.'),
      stuckHighMiddayHours: setting(3, 'hours', 'starting', ['montross2006', 'both2015'], 'Daytime hours at >= 70 °F pinned at >= 99% RH that flag a stuck humidity sensor.'),
      minPlausibleTempF: setting(-40, '°F', 'sourced', ['housesContract'], 'Lower plausible greenhouse air temperature bound (matches js/climate.js).'),
      maxPlausibleTempF: setting(150, '°F', 'sourced', ['housesContract'], 'Upper plausible greenhouse air temperature bound (matches js/climate.js).'),
      minPlausibleRh: setting(1, '% RH', 'sourced', ['housesContract'], 'Lower valid RH bound: 0 means no humidity sensor, never dry air (matches js/climate.js and js/houses.js).'),
      maxPlausibleRh: setting(100, '% RH', 'sourced', ['housesContract'], 'Upper valid RH bound.')
    },
    candidates: {
      rh85_4h: {
        minRh: setting(85, '% RH', 'starting', ['ownerDec11', 'umnGrayMold', 'umnLeafMold'], 'Calibration candidate 1: plain humidity at or above 85%.'),
        minHours: setting(4, 'hours', 'starting', ['ownerDec11'], 'Calibration candidate 1 duration: at least 4 hours in a night.')
      },
      rh90_4h: {
        minRh: setting(90, '% RH', 'starting', ['ownerDec11', 'uconnTomatoGrayMold', 'ucipmBotrytis'], 'Calibration candidate 2: plain humidity at or above 90%.'),
        minHours: setting(4, 'hours', 'starting', ['ownerDec11'], 'Calibration candidate 2 duration: at least 4 hours in a night.')
      }
    },
    speaking: {
      maxLinesPerHousePerEvening: setting(1, 'lines', 'sourced', ['ownerDec11'], 'Hard speaking cap: at most one evening line per house for the worst risk.'),
      consecutiveBorderlineSpeakNights: setting(2, 'nights', 'starting', ['ownerDec11'], 'Consecutive borderline nights before a tomato-only house speaks on watch alone.')
    }
  };

  /* ---------- The 8 crop x disease rules (keyed by rule id; every threshold named & sourced) ---------- */
  const BORROW_META = { borrowedFrom: 'tomato-gray-mold', cropSpecificData: 'none found' };
  const DISEASES = {
    'tomato-gray-mold': {
      id: 'tomato-gray-mold',
      crop: 'tomato',
      disease: 'gray-mold',
      label: 'Gray mold',
      pathogen: 'Botrytis cinerea',
      mode: 'night',
      fastWetLeaf: false,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempActiveF: setting([55, 77], '°F', 'sourced', ['oneill1997', 'umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold', 'uconnGeneralBotrytis', 'inraeTomatoBotrytis'], 'Active window 55–77 °F (core 59–75 °F; O\'Neill 1997 peak stem canker at 59 °F).'),
        suppressedAboveF: setting(82, '°F', 'sourced', ['umnGrayMold', 'inraeTomatoBotrytis'], 'Growth and sporulation suppressed above 82 °F (UMN Extension).'),
        watchEffectiveWetHours: setting(4, 'hours', 'starting', ['uconnTomatoGrayMold', 'umnGrayMold', 'oneill1997'], 'Watch bar at 4 effective wet hours (UConn 4–6 h, UMN/OSU 5–8 h).'),
        badEffectiveWetHours: setting(5, 'hours', 'sourced', ['umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold', 'ucipmBotrytis'], 'Bad bar at >= 5 effective wet hours (converging UConn 4–6 h, UMN/OSU 5–8 h, UC IPM >= 6 h).'),
        watchLowVpdHours: setting(6, 'hours', 'sourced', ['oneill1997', 'ucipmBotrytis'], 'Watch bar at >= 6 hours with VPD < 0.20 kPa or RH >= 90% (escalates to Bad if freshly pruned).'),
        prunedWindowHours: setting(24, 'hours', 'sourced', ['oneill1997'], 'Pruning-wound susceptibility window (drops from 60% at 0 h to 8% by 24 h).'),
        scoutDays: setting([3, 5], 'days', 'starting', ['inraeTomatoBotrytis'], 'No tight published tomato incubation day count found; starting check derived from 3–4 d sporulation cycle.'),
        spreadDays: setting([3, 4], 'days', 'sourced', ['inraeTomatoBotrytis'], 'Sporulation can start in 3 days; complete cycle ~4 days under favorable humid conditions.')
      },
      action: {
        climate: 'Run dusk and sunrise heat-and-vent purges (2–3x/hr) and keep VPD above 0.5 kPa entering evening.',
        airflow: 'Keep circulation fans running continuously; prune tomatoes in the dry afternoon rather than before a damp night.',
        watering: 'Drip only and stop watering at least 3 hours before sunset so bed tops dry before evening.'
      }
    },
    'tomato-leaf-mold': {
      id: 'tomato-leaf-mold',
      crop: 'tomato',
      disease: 'leaf-mold',
      label: 'Leaf mold',
      pathogen: 'Passalora fulva',
      mode: 'multi-night',
      fastWetLeaf: false,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempActiveF: setting([50, 90], '°F', 'sourced', ['umnLeafMold', 'ncsuTomatoFoliar', 'illinoisRpd941', 'inraeTomatoLeafMold'], 'Active 50–90 °F (peak 68–79 °F; limited below 52 °F).'),
        rhMinPct: setting(85, '% RH', 'sourced', ['umnLeafMold', 'cornellLeafMold', 'ncsuTomatoFoliar', 'illinoisRpd941', 'inraeTomatoLeafMold'], 'RH >= 85% drives germination and severe epidemics; free water is not required.'),
        nightMinHours: setting(8, 'hours', 'starting', ['inraeTomatoLeafMold', 'ownerDec11'], 'Starting per-night humid duration (no single-night minimum published in U.S. extension pages; calibrate against logs).'),
        consecutiveNightsForBad: setting(2, 'nights', 'starting', ['inraeTomatoLeafMold', 'ownerDec11'], 'Multi-night rule: >= 2 consecutive humid nights (never alerts on a single night).'),
        cumulative48hHoursForBad: setting(24, 'hours', 'sourced', ['inraeTomatoLeafMold'], 'INRAE 24–48 h contamination period across multiple humid nights.'),
        scoutDays: setting([7, 15], 'days', 'sourced', ['cornellLeafMold', 'illinoisRpd941', 'inraeTomatoLeafMold'], 'Open scouting at day 7 (Cornell) and re-check at day 10–14 (Illinois/INRAE).'),
        spreadDays: setting([10, 12], 'days', 'sourced', ['umnLeafMold', 'cornellLeafMold', 'inraeTomatoLeafMold'], 'New lower-leaf spores form within 10–12 days (full window 8–15 d).')
      },
      action: {
        climate: 'Break the multi-night >= 85% RH streak with evening and sunrise heat-and-vent purges.',
        airflow: 'Keep continuous circulation airflow through the lower canopy and thin lower leaves when dry.',
        watering: 'Drip only early in the day so surfaces dry by mid-afternoon.'
      }
    },
    'cucumber-downy-mildew': {
      id: 'cucumber-downy-mildew',
      crop: 'cucumber',
      disease: 'downy-mildew',
      label: 'Downy mildew',
      pathogen: 'Pseudoperonospora cubensis',
      mode: 'night',
      fastWetLeaf: true,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempActiveF: setting([46, 81], '°F', 'sourced', ['ontarioCucurbitDm', 'cornellCucurbitDm', 'inraeCucurbitDm', 'neufeldOjiambo2012'], 'Active infection 46–81 °F (peak 59–77 °F; daytime > 86 °F slows infection).'),
        watchEffectiveWetHours: setting(2, 'hours', 'sourced', ['neufeldOjiambo2012', 'inraeCucurbitDm'], 'Watch bar at >= 2 effective wet hours when sensor-band hours could mask a 2 h infection window.'),
        badNominalWetHours: setting(2, 'hours', 'sourced', ['neufeldOjiambo2012', 'inraeCucurbitDm', 'ontarioCucurbitDm'], 'Bad bar at >= 2 nominal wet hours (cucumber infects in 2 h at 68 °F per Neufeld & Ojiambo 2012 and INRAE).'),
        badEffectiveWetHours: setting(5, 'hours', 'starting', ['neufeldOjiambo2012', 'ncsuCucurbitDm'], 'Bad bar also reached at >= 5 effective wet hours even when nominal wetness is short.'),
        sporulationWetHours: setting(6, 'hours', 'sourced', ['inraeCucurbitDm', 'ncsuCucurbitDm'], 'Heavy sporulation threshold: >= 6 hours near saturation / wet.'),
        scoutDays: setting([4, 7], 'days', 'sourced', ['ontarioCucurbitDm', 'cornellCucurbitDm', 'inraeCucurbitDm'], 'Scout day 4–7 after a wet night (extend to day 12 in cool spells).'),
        spreadDays: setting([3, 5], 'days', 'sourced', ['inraeCucurbitDm', 'ontarioCucurbitDm'], 'Fastest secondary spread: first sporangiophores in 3–4 d (INRAE), new sporangia within 5 d (Ontario).')
      },
      action: {
        climate: 'Prevent even a 2-hour dew event with dusk and pre-sunrise heat-and-vent purges.',
        airflow: 'Run circulation fans continuously through dusk, night, and sunrise; keep trellised vines open.',
        watering: 'Drip only early in the day; stop at least 3 hours before sunset with no overhead misting.'
      }
    },
    'cucumber-powdery-mildew': {
      id: 'cucumber-powdery-mildew',
      crop: 'cucumber',
      disease: 'powdery-mildew',
      label: 'Powdery mildew',
      pathogen: 'Podosphaera xanthii',
      mode: 'weekly-scout',
      fastWetLeaf: false,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempActiveF: setting([50, 90], '°F', 'sourced', ['cornellCucurbitPm', 'illinoisRpd925', 'inraePowderyMildew', 'son2025'], 'Active 50–90 °F (peak 68–81 °F; arrested >= 100 °F); spans most normal greenhouse cucumber days.'),
        wetHourTrigger: setting(null, 'hours', 'sourced', ['cornellCucurbitPm', 'illinoisRpd925', 'inraePowderyMildew', 'son2025', 'ownerDec11'], 'None found / not applicable: free water inhibits infection, which occurs down to 46–50% RH; weekly scouting only, never a night climate alarm.'),
        weeklyScoutLeaves: setting(50, 'leaves', 'sourced', ['cornellCucurbitPm'], 'Inspect 50 older leaves (upper and lower surfaces) weekly starting at fruit initiation.'),
        scoutDays: setting([3, 7], 'days', 'sourced', ['cornellCucurbitPm', 'illinoisRpd925', 'inraePowderyMildew'], 'Incubation 3–7 days.'),
        spreadDays: setting([4, 7], 'days', 'sourced', ['inraePowderyMildew', 'illinoisRpd925', 'cornellCucurbitPm'], 'Conidia form in 4–7 days (heavy spore load by 7–10 d).')
      },
      action: {
        climate: 'No wet-night purge alarm; heat at least 1 hour before sunset with steady venting to avoid wide RH swings.',
        airflow: 'Keep steady circulation airflow and open vine spacing.',
        watering: 'Water early in the day without drought-stressing plants; scout 50 older leaves weekly.'
      }
    },
    'lettuce-downy-mildew': {
      id: 'lettuce-downy-mildew',
      crop: 'lettuce',
      disease: 'downy-mildew',
      label: 'Downy mildew',
      pathogen: 'Bremia lactucae',
      mode: 'night',
      fastWetLeaf: true,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempActiveF: setting([41, 75], '°F', 'sourced', ['inraeLettuceDm', 'fall2015', 'fall2016', 'su2004'], 'Overall window 41–75 °F (core 50–68 °F, peak 59 °F; drops sharply above 75–77 °F).'),
        watchEffectiveWetHours: setting(2, 'hours', 'sourced', ['fall2015', 'fall2016', 'inraeLettuceDm'], 'Watch bar at >= 2 effective wet hours (biological infection minimum 2–3 h).'),
        badNominalWetHours: setting(3, 'hours', 'sourced', ['fall2015', 'fall2016', 'inraeLettuceDm'], 'Bad bar at >= 3 nominal wet hours (BREMCAST 3–5 h morning wetness; INRAE 2–3 h infection).'),
        badEffectiveWetHours: setting(5, 'hours', 'starting', ['fall2016', 'ucipmLettuceModel'], 'Bad bar also reached at >= 5 effective wet hours.'),
        postSunriseBadHours: setting(2, 'hours', 'sourced', ['fall2016', 'ucipmLettuceModel'], 'Lingering post-sunrise leaf wetness (>= 2 h after dawn) with >= 2 nominal wet hours escalates to Bad.'),
        sporulationRhPct: setting(90, '% RH', 'sourced', ['su2004'], 'Night sporulation rises markedly at RH >= 90% in still air (< 0.5 m/s).'),
        scoutDays: setting([5, 7], 'days', 'sourced', ['inraeLettuceDm', 'fall2016'], 'Scout day 5–7 and re-check day 10–14 in cool houses.'),
        spreadDays: setting([5, 5], 'days', 'sourced', ['inraeLettuceDm'], 'Complete cycle < 5 days under very favorable conditions (INRAE); separate U.S./Canadian peer-reviewed latent range none found.')
      },
      action: {
        climate: 'Run an evening heat-and-vent purge plus a sunrise warm-up/vent so morning dew dries well before 2 hours after dawn.',
        airflow: 'Keep air moving continuously across the canopy (> 0.5 m/s stops sporulation even at high RH).',
        watering: 'Use drip early in the day so foliage and bed tops enter evening dry.'
      }
    },
    'lettuce-gray-mold': {
      id: 'lettuce-gray-mold',
      crop: 'lettuce',
      disease: 'gray-mold',
      label: 'Gray mold',
      pathogen: 'Botrytis cinerea',
      mode: 'night',
      fastWetLeaf: false,
      borrowed: true,
      borrowedFrom: 'tomato-gray-mold',
      borrowedNote: 'No lettuce-specific figures found; borrowed from tomato gray mold. Air T/RH alone under-detects basal crown rot against damp soil.',
      thresholds: {
        tempActiveF: setting([55, 75], '°F', 'borrowed', ['umnGrayMold', 'oneill1997', 'ucipmLettuceBotrytis', 'umassVegNotes2026', 'inraeLettuceBotrytis'], 'Borrowed from tomato gray mold (lettuce-specific numeric range: none found).', BORROW_META),
        watchEffectiveWetHours: setting(4, 'hours', 'borrowed', ['uconnTomatoGrayMold', 'umnGrayMold'], 'Borrowed from tomato gray mold (lettuce-specific wet-hour count: none found).', BORROW_META),
        badEffectiveWetHours: setting(5, 'hours', 'borrowed', ['umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold'], 'Borrowed from tomato gray mold (lettuce-specific wet-hour count: none found).', BORROW_META),
        scoutDays: setting([3, 5], 'days', 'borrowed', ['inraeTomatoBotrytis'], 'Borrowed from tomato gray mold (lettuce-specific incubation: none found).', BORROW_META),
        spreadDays: setting([3, 4], 'days', 'borrowed', ['inraeTomatoBotrytis'], 'Borrowed from tomato gray mold (lettuce-specific latent period: none found).', BORROW_META)
      },
      action: {
        climate: 'Run dusk and sunrise heat-and-vent purges; avoid row cover unless frost requires it.',
        airflow: 'Keep continuous circulation airflow and open plant spacing around basal leaves.',
        watering: 'Drip only early in the day so soil surfaces and lower leaves stay dry into evening.'
      }
    },
    'basil-downy-mildew': {
      id: 'basil-downy-mildew',
      crop: 'basil',
      disease: 'downy-mildew',
      label: 'Downy mildew',
      pathogen: 'Peronospora belbahrii',
      mode: 'night',
      fastWetLeaf: true,
      borrowed: false,
      borrowedFrom: null,
      borrowedNote: null,
      thresholds: {
        tempInfectionF: setting([41, 83], '°F', 'sourced', ['umassBasilDm', 'uconnBasilDm', 'cohenBenNaim2016'], 'Infection active 41–83 °F (peak 59–68 °F).'),
        tempSporulationF: setting([50, 78], '°F', 'sourced', ['umassBasilDm', 'cohenBenNaim2016'], 'Dark-night sporulation 50–78 °F; stops at >= 82 °F (zero at 82.4 °F).'),
        watchEffectiveWetHours: setting(4, 'hours', 'sourced', ['umassBasilDm', 'uconnBasilDm', 'cohenBenNaim2016'], 'Watch bar at >= 4 effective wet hours.'),
        badContinuousWetHours: setting(4, 'hours', 'sourced', ['umassBasilDm', 'uconnBasilDm', 'cohenBenNaim2016'], 'Bad infection bar: >= 4 continuous nominal wet hours (10 min drying break suppresses infection).'),
        badEffectiveWetHours: setting(5, 'hours', 'sourced', ['cohenBenNaim2016'], 'Bad infection bar also reached at >= 5 effective wet hours (steep jump at 5 h in Cohen & Ben-Naim 2016).'),
        sporulationDarkRhPct: setting(95, '% RH', 'sourced', ['uconnBasilDm', 'cohenBenNaim2016'], 'Dark-night sporulation without free water requires RH >= 95% (almost nullified at 85.1% RH).'),
        sporulationWatchRhPct: setting(90, '% RH', 'starting', ['cohenBenNaim2016', 'montross2006'], 'Watch dark sporulation when air reads RH >= 90% (within +4% sensor error + canopy humidity of 95%).'),
        sporulationDarkHours: setting(7.5, 'hours', 'sourced', ['uconnBasilDm', 'cohenBenNaim2016', 'umassBasilDm'], 'Mature spores require >= 7.5 dark hours before sunrise.'),
        scoutDays: setting([5, 10], 'days', 'sourced', ['umassBasilDm', 'uconnBasilDm', 'cohenBenNaim2016'], 'Begin scouting day 5–6 (5–10 d range).'),
        spreadDays: setting([6, 7], 'days', 'sourced', ['cohenBenNaim2016'], 'Heavy sporulation by 6–7 days post-inoculation on a humid dark night.')
      },
      action: {
        climate: 'Run an evening heat-and-vent purge to hold night air well below 85–95% RH.',
        airflow: 'Keep continuous nocturnal circulation fanning (0.4–1.5 m/s) across the basil canopy.',
        watering: 'Drip or morning watering only; never enter darkness with wet basil leaves.'
      }
    },
    'basil-gray-mold': {
      id: 'basil-gray-mold',
      crop: 'basil',
      disease: 'gray-mold',
      label: 'Gray mold',
      pathogen: 'Botrytis cinerea',
      mode: 'night',
      fastWetLeaf: false,
      borrowed: true,
      borrowedFrom: 'tomato-gray-mold',
      borrowedNote: 'No basil-specific climate curve found; borrowed from tomato gray mold, with basil 48 h post-cut stem susceptibility.',
      thresholds: {
        tempActiveF: setting([55, 75], '°F', 'borrowed', ['umnGrayMold', 'oneill1997', 'uconnGeneralBotrytis'], 'Borrowed from tomato gray mold (basil-specific numeric temp range: none found).', BORROW_META),
        watchEffectiveWetHours: setting(4, 'hours', 'borrowed', ['uconnTomatoGrayMold', 'umnGrayMold', 'sharabani1999'], 'Borrowed from tomato gray mold; Watch on basil only when harvest cuts are within 48 h.', BORROW_META),
        badEffectiveWetHours: setting(5, 'hours', 'borrowed', ['umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold'], 'Borrowed from tomato gray mold (basil-specific wet-hour count: none found).', BORROW_META),
        postCutSusceptibleHours: setting(48, 'hours', 'sourced', ['sharabani1999'], 'Harvest-cut basil stems are highly susceptible right after cutting and rarely diseased by 48 h as wounds seal.'),
        scoutDays: setting([3, 5], 'days', 'borrowed', ['inraeTomatoBotrytis'], 'Borrowed from tomato gray mold (basil-specific incubation: none found).', BORROW_META),
        spreadDays: setting([3, 4], 'days', 'borrowed', ['inraeTomatoBotrytis'], 'Borrowed from tomato gray mold (basil-specific latent period: none found).', BORROW_META)
      },
      action: {
        climate: 'Run dusk and sunrise heat-and-vent purges, especially during the 48 hours after harvest cuts.',
        airflow: 'Keep circulation fans running continuously across cut stems.',
        watering: 'Drip only early in the day; keep newly cut basil stems dry into darkness.'
      }
    }
  };

  /* ---------- Time zone & DST-safe calendar helpers (independent of host TZ) ---------- */
  const FORMATTERS = new Map();
  function formatterFor(timeZone) {
    if (!FORMATTERS.has(timeZone)) {
      FORMATTERS.set(timeZone, new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }));
    }
    return FORMATTERS.get(timeZone);
  }

  function localParts(ms, timeZone) {
    const parts = formatterFor(timeZone).formatToParts(new Date(ms));
    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      hour: Number(map.hour) % 24,
      minute: Number(map.minute)
    };
  }

  function isIsoDate(str) {
    if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
      return false;
    }
    const [y, m, d] = str.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function addIsoDays(isoDate, delta) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + delta));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
  }

  function isoDayDiff(a, b) {
    const [ay, am, ad] = a.split('-').map(Number);
    const [by, bm, bd] = b.split('-').map(Number);
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
  }

  function localToUtcMs(isoDate, hour, timeZone) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const targetWall = Date.UTC(y, m - 1, d, hour, 0);
    let guess = targetWall;
    for (let i = 0; i < 4; i++) {
      const p = localParts(guess, timeZone);
      const [py, pm, pd] = p.date.split('-').map(Number);
      const wall = Date.UTC(py, pm - 1, pd, p.hour, p.minute);
      const diff = targetWall - wall;
      if (diff === 0) {
        return guess;
      }
      guess += diff;
    }
    return guess;
  }

  function buildNightSlots(eveningDate, sunsetHour, sunriseHour, duskHours, sunriseHours, timeZone) {
    const nextDate = addIsoDays(eveningDate, 1);
    const dayEndHour = sunriseHour + sunriseHours;
    const startMs = localToUtcMs(eveningDate, sunsetHour, timeZone);
    const endMs = localToUtcMs(nextDate, dayEndHour, timeZone);
    const standardCount = (24 - sunsetHour) + dayEndHour + 1;
    const seen = new Map();
    const slots = [];
    for (let ms = startMs; ms <= endMs + 1000 && slots.length < 36; ms += HOUR_MS) {
      const p = localParts(ms, timeZone);
      const key = `${p.date} ${pad2(p.hour)}`;
      const repeatIndex = (seen.get(key) || 0) + 1;
      seen.set(key, repeatIndex);
      let phase = 'night';
      let isDark = true;
      let isPostSunrise = false;
      if (p.date === eveningDate && p.hour >= sunsetHour && p.hour < sunsetHour + duskHours) {
        phase = 'dusk';
        isDark = true;
      } else if (p.date === nextDate && p.hour >= sunriseHour && p.hour < dayEndHour) {
        phase = 'sunrise';
        isDark = false;
        isPostSunrise = true;
      } else if (p.date === nextDate && p.hour >= dayEndHour) {
        phase = 'day';
        isDark = false;
        isPostSunrise = true;
      }
      const timeLabel = `${pad2(p.hour)}:00`;
      slots.push({
        index: slots.length,
        ms,
        date: p.date,
        hour: p.hour,
        time: timeLabel,
        label: repeatIndex > 1 ? `${timeLabel} (2nd)` : timeLabel,
        repeatIndex,
        phase,
        isDark,
        isPostSunrise
      });
    }
    let clockChange = null;
    if (slots.length < standardCount) {
      clockChange = 'spring-forward';
    } else if (slots.length > standardCount) {
      clockChange = 'fall-back';
    }
    return { slots, clockChange, startMs, endMs, eveningDate, nextDate, dayEndHour };
  }

  /* ---------- Plan & house helpers (through js/farmcore.js) ---------- */
  function matchTrackedCrop(rawText) {
    const text = String(rawText || '').toLowerCase();
    for (const crop of TRACKED_CROPS) {
      if (text.includes(crop)) {
        return crop;
      }
    }
    return null;
  }

  function cropsInHouse(eng, gardenId, date) {
    if (!eng || !gardenId || !date) {
      return { covered: false, gardenId: gardenId || null, date: date || null, standingCrops: [], modeledCrops: [], occupants: [] };
    }
    const coveredIds = F.houseIds(eng);
    const covered = coveredIds.includes(gardenId);
    if (!covered) {
      return { covered: false, gardenId, date, standingCrops: [], modeledCrops: [], occupants: [] };
    }
    const u = F.units(eng, gardenId, date);
    const occ = (u && u.climate && u.climate.occupants) || [];
    const standing = [];
    const modeled = [];
    for (const o of occ) {
      const rec = typeof eng.crop === 'function' ? eng.crop(o.cropId) : null;
      const raw = `${o.crop || ''} ${(rec && rec.kind) || ''} ${(rec && rec.name) || ''} ${o.cropId || ''}`;
      const label = (rec && rec.name) || o.crop || o.cropId;
      if (label && !standing.includes(label)) {
        standing.push(label);
      }
      const key = matchTrackedCrop(raw);
      if (key && !modeled.includes(key)) {
        modeled.push(key);
      }
    }
    return { covered: true, gardenId, date, standingCrops: standing, modeledCrops: modeled, occupants: occ };
  }

  function resolveOffsets(houseOrPreset, customOffsets) {
    let presetName = 'doublePolyHaf';
    if (typeof houseOrPreset === 'string' && SETTINGS.leafOffsets[houseOrPreset]) {
      presetName = houseOrPreset;
    } else if (houseOrPreset && typeof houseOrPreset === 'object') {
      if (typeof houseOrPreset.preset === 'string' && SETTINGS.leafOffsets[houseOrPreset.preset]) {
        presetName = houseOrPreset.preset;
      } else {
        const cover = String((houseOrPreset.plan && houseOrPreset.plan.cover) || houseOrPreset.cover || '').toLowerCase();
        const haf = houseOrPreset.plan && houseOrPreset.plan.hafFans;
        const gearHaf = houseOrPreset.gear && houseOrPreset.gear.haf && houseOrPreset.gear.haf.n;
        const isGlass = cover.includes('glass') || String(houseOrPreset.id || '').toLowerCase() === 'glass';
        const noHaf = (finite(haf) && haf === 0) || (finite(gearHaf) && gearHaf === 0);
        if (isGlass || noHaf) {
          presetName = 'singleGlass';
        }
      }
    }
    const src = SETTINGS.leafOffsets[presetName];
    const base = {
      preset: presetName,
      duskF: src.duskF.value,
      nightF: src.nightF.value,
      sunriseWarmingF: src.sunriseWarmingF.value,
      sunriseFlatF: src.sunriseFlatF.value,
      dayF: src.dayF.value
    };
    if (customOffsets && typeof customOffsets === 'object') {
      for (const k of ['duskF', 'nightF', 'sunriseWarmingF', 'sunriseFlatF', 'dayF']) {
        if (finite(customOffsets[k])) {
          base[k] = customOffsets[k];
        }
      }
    }
    return base;
  }

  /* ---------- Reading normalization (supports houses.js, climate.js, and plain hourly arrays) ---------- */
  function parseClockHour(raw) {
    if (finite(raw)) {
      const h = Math.floor(raw);
      return h >= 0 && h <= 23 ? h : null;
    }
    if (typeof raw === 'string') {
      const m = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
      if (m) {
        const h = Number(m[1]);
        const mi = Number(m[2]);
        if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) {
          return h;
        }
      }
    }
    return null;
  }

  function cleanTemp(raw) {
    const lo = SETTINGS.sensorHealth.minPlausibleTempF.value;
    const hi = SETTINGS.sensorHealth.maxPlausibleTempF.value;
    return finite(raw) && raw >= lo && raw <= hi ? raw : null;
  }

  function cleanRh(raw) {
    const lo = SETTINGS.sensorHealth.minPlausibleRh.value;
    const hi = SETTINGS.sensorHealth.maxPlausibleRh.value;
    return finite(raw) && raw >= lo && raw <= hi ? raw : null;
  }

  function flattenReadings(input) {
    if (!input) {
      return [];
    }
    if (Array.isArray(input)) {
      const out = [];
      for (const item of input) {
        if (!item || typeof item !== 'object') {
          continue;
        }
        if (Array.isArray(item.points)) {
          for (const pt of item.points) {
            if (pt && typeof pt === 'object') {
              out.push({ ...pt, date: pt.date || item.date });
            }
          }
        } else {
          out.push(item);
        }
      }
      return out;
    }
    if (typeof input === 'object') {
      if (Array.isArray(input.points)) {
        return input.points.map(pt => ({ ...pt, date: pt.date || input.date }));
      }
      const out = [];
      for (const [dateKey, val] of Object.entries(input)) {
        if (val && typeof val === 'object' && Array.isArray(val.points)) {
          for (const pt of val.points) {
            if (pt && typeof pt === 'object') {
              out.push({ ...pt, date: pt.date || val.date || dateKey });
            }
          }
        }
      }
      return out;
    }
    return [];
  }

  function normalizeOne(raw, timeZone) {
    if (!raw || typeof raw !== 'object') {
      return null;
    }
    let ms = null;
    if (finite(raw.ms)) {
      ms = raw.ms;
    } else if (finite(raw.time)) {
      ms = raw.time;
    } else if (typeof raw.at === 'string' && raw.at.trim()) {
      const parsed = Date.parse(raw.at);
      if (Number.isFinite(parsed)) {
        ms = parsed;
      }
    }
    let date = isIsoDate(raw.date) ? raw.date : null;
    let hour = parseClockHour(raw.hour);
    if (hour === null && typeof raw.t === 'string') {
      hour = parseClockHour(raw.t);
    }
    if (hour === null && typeof raw.time === 'string') {
      hour = parseClockHour(raw.time);
    }
    if (ms !== null) {
      const lp = localParts(ms, timeZone);
      if (!date) {
        date = lp.date;
      }
      if (hour === null) {
        hour = lp.hour;
      }
    }
    let tempRaw = null;
    if (finite(raw.tempF)) {
      tempRaw = raw.tempF;
    } else if (finite(raw.temp)) {
      tempRaw = raw.temp;
    } else if (finite(raw.t)) {
      tempRaw = raw.t;
    }
    let rhRaw = null;
    if (finite(raw.rh)) {
      rhRaw = raw.rh;
    } else if (finite(raw.hum)) {
      rhRaw = raw.hum;
    }
    const repeatIndex = finite(raw.repeatIndex) ? raw.repeatIndex : null;
    return { ms, date, hour, repeatIndex, tempF: cleanTemp(tempRaw), rh: cleanRh(rhRaw) };
  }

  function inferEveningDate(items, sunsetHour, dayEndHour) {
    const dated = items.filter(x => x && isIsoDate(x.date));
    if (!dated.length) {
      return '2027-03-21';
    }
    const eveningItem = dated.find(x => x.hour !== null && x.hour >= sunsetHour);
    if (eveningItem) {
      return eveningItem.date;
    }
    const morningItem = dated.find(x => x.hour !== null && x.hour <= dayEndHour);
    if (morningItem) {
      return addIsoDays(morningItem.date, -1);
    }
    return dated[0].date;
  }

  function resolveSunHours(input, eveningDate) {
    let sunsetHour = SETTINGS.phases.defaultSunsetHour.value;
    let sunriseHour = SETTINGS.phases.defaultSunriseHour.value;
    if (finite(input.latitude) && isIsoDate(eveningDate)) {
      const sky = C.clearSky(input.latitude, eveningDate);
      sunsetHour = clamp(Math.round(12 + sky.dayHours / 2), 15, 21);
      sunriseHour = clamp(Math.round(12 - sky.dayHours / 2), 4, 8);
    }
    if (finite(input.sunsetHour)) {
      sunsetHour = clamp(Math.round(input.sunsetHour), 14, 22);
    }
    if (finite(input.sunriseHour)) {
      sunriseHour = clamp(Math.round(input.sunriseHour), 3, 9);
    }
    return { sunsetHour, sunriseHour };
  }

  /* ---------- Sensor health checks (no humidity sensor, silent, stuck at 99%) ---------- */
  function detectStuckHigh(observedHours, extraDayReadings) {
    const sh = SETTINGS.sensorHealth;
    const stuckRh = sh.stuckHighRh.value;
    const minHours = sh.stuckHighMinHours.value;
    const flatSpan = sh.stuckHighFlatSpanPct.value;
    const warmTemp = sh.stuckHighWarmTempF.value;
    const warmRise = sh.stuckHighWarmRiseF.value;
    const middayMin = sh.stuckHighMiddayHours.value;

    const valid = observedHours.filter(h => h.tempF !== null && h.rh !== null);
    if (valid.length >= minHours) {
      const rhs = valid.map(h => h.rh);
      const minRh = Math.min(...rhs);
      const maxRh = Math.max(...rhs);
      if (minRh >= stuckRh - EPS && maxRh - minRh <= flatSpan + EPS) {
        return {
          stuck: true,
          reason: `Humidity sensor stayed pinned at ${round(minRh, 1)}–${round(maxRh, 1)}% across all ${valid.length} observed hours.`
        };
      }
      let runCount = 0;
      let runMinTemp = Infinity;
      for (const h of observedHours) {
        if (h.tempF !== null && h.rh !== null && h.rh >= stuckRh - EPS) {
          runCount++;
          runMinTemp = Math.min(runMinTemp, h.tempF);
          const warmingPhase = h.phase === 'sunrise' || h.phase === 'day';
          const tempRise = h.tempF - runMinTemp;
          if (warmingPhase && runCount >= minHours && h.tempF >= warmTemp - EPS && tempRise >= warmRise - EPS) {
            return {
              stuck: true,
              reason: `Humidity sensor stayed pinned at >= ${stuckRh}% through a ${round(tempRise, 1)} °F warm-up to ${round(h.tempF, 1)} °F.`
            };
          }
        } else {
          runCount = 0;
          runMinTemp = Infinity;
        }
      }
    }
    const middayBuckets = new Map();
    for (const r of extraDayReadings || []) {
      if (r.tempF === null || r.rh === null || !r.date || r.hour === null) {
        continue;
      }
      const key = `${r.date} ${pad2(r.hour)}`;
      if (!middayBuckets.has(key)) {
        middayBuckets.set(key, { temps: [], rhs: [] });
      }
      const mb = middayBuckets.get(key);
      mb.temps.push(r.tempF);
      mb.rhs.push(r.rh);
    }
    let middayWarmStuckCount = 0;
    for (const mb of middayBuckets.values()) {
      const avgT = mb.temps.reduce((sum, v) => sum + v, 0) / mb.temps.length;
      const avgRh = mb.rhs.reduce((sum, v) => sum + v, 0) / mb.rhs.length;
      if (avgT >= warmTemp - EPS && avgRh >= stuckRh - EPS) {
        middayWarmStuckCount++;
      }
    }
    if (middayWarmStuckCount >= middayMin) {
      return {
        stuck: true,
        reason: `Humidity sensor stayed pinned at >= ${stuckRh}% across ${middayWarmStuckCount} warm daytime hours (>= ${warmTemp} °F).`
      };
    }
    return { stuck: false, reason: null };
  }

  function maxMissingRun(hours) {
    let best = 0;
    let cur = 0;
    let trailing = 0;
    let lastObserved = null;
    for (const h of hours) {
      if (h.missing) {
        cur++;
        if (cur > best) {
          best = cur;
        }
      } else {
        cur = 0;
        lastObserved = h;
      }
    }
    for (let i = hours.length - 1; i >= 0; i--) {
      if (hours[i].missing) {
        trailing++;
      } else {
        break;
      }
    }
    return { maxGap: best, trailingGap: trailing, lastObserved };
  }

  /* ---------- Per-disease evaluation (reads named settings only) ---------- */
  function inTempBand(tempF, band) {
    return finite(tempF) && tempF >= band[0] - EPS && tempF <= band[1] + EPS;
  }

  function countInTempWindow(hours, band) {
    let wet = 0;
    let maybe = 0;
    let evap = 0;
    let rh85 = 0;
    let rh90 = 0;
    let lowVpd = 0;
    let postSunriseWet = 0;
    let maxContWet = 0;
    let curContWet = 0;
    let minWetT = Infinity;
    let maxWetT = -Infinity;
    const maybeW = SETTINGS.wetness.maybeWeight.value;
    const wetW = SETTINGS.wetness.wetWeight.value;
    const lowVpdLim = SETTINGS.wetness.lowVpdKpa.value;
    const rh85Lim = DISEASES['tomato-leaf-mold'].thresholds.rhMinPct.value;
    const rh90Lim = SETTINGS.candidates.rh90_4h.minRh.value;

    for (const h of hours) {
      if (h.missing || !inTempBand(h.tempF, band)) {
        curContWet = 0;
        continue;
      }
      if (h.state === 'WET') {
        wet += wetW;
        curContWet += wetW;
        if (curContWet > maxContWet) {
          maxContWet = curContWet;
        }
        if (h.isPostSunrise) {
          postSunriseWet += wetW;
        }
        minWetT = Math.min(minWetT, h.tempF);
        maxWetT = Math.max(maxWetT, h.tempF);
      } else {
        curContWet = 0;
        if (h.state === 'MAYBE') {
          maybe += 1;
          minWetT = Math.min(minWetT, h.tempF);
          maxWetT = Math.max(maxWetT, h.tempF);
        }
        if (h.evapCarryoverHours > 0) {
          evap += h.evapCarryoverHours;
        }
      }
      if (h.rh >= rh85Lim - EPS) {
        rh85 += 1;
      }
      if (h.rh >= rh90Lim - EPS) {
        rh90 += 1;
      }
      if (h.vpdKpa !== null && h.vpdKpa < lowVpdLim - EPS) {
        lowVpd += 1;
      }
    }
    return {
      wetHours: round(wet, 1),
      maybeHours: maybe,
      evapLagHours: round(evap, 1),
      effectiveWetHours: round(wet + maybe * maybeW + evap, 1),
      maxContinuousWetHours: round(maxContWet, 1),
      rh85Hours: rh85,
      rh90Hours: rh90,
      lowVpdHours: lowVpd,
      postSunriseWetHours: round(postSunriseWet, 1),
      wetWindowTempRangeF: minWetT <= maxWetT ? [round(minWetT, 1), round(maxWetT, 1)] : null
    };
  }

  function countDarkSporulation(hours, band, rhNominal, rhWatch, rhErrorPct) {
    let nominal = 0;
    let watchBand = 0;
    for (const h of hours) {
      if (h.missing || !h.isDark || !inTempBand(h.tempF, band)) {
        continue;
      }
      if (h.rh >= rhNominal - EPS) {
        nominal += 1;
      }
      if (Math.min(100, h.rh + rhErrorPct) >= rhNominal - EPS || h.rh >= rhWatch - EPS) {
        watchBand += 1;
      }
    }
    return { nominal, watchBand };
  }

  function evaluateDisease(rule, hours, context) {
    const th = rule.thresholds;
    const prior = context.prior || {};
    const events = context.events || {};
    const base = {
      id: rule.id,
      crop: rule.crop,
      disease: rule.disease,
      label: rule.label,
      pathogen: rule.pathogen,
      mode: rule.mode,
      fastWetLeaf: rule.fastWetLeaf,
      borrowed: rule.borrowed,
      borrowedFrom: rule.borrowedFrom,
      borrowedNote: rule.borrowedNote,
      nightWarning: false,
      weeklyScout: rule.mode === 'weekly-scout',
      scoutDays: th.scoutDays.value,
      spreadDays: th.spreadDays.value,
      action: rule.action
    };

    if (rule.id === 'cucumber-powdery-mildew') {
      return {
        ...base,
        level: 'weekly-scout',
        reason: 'Powdery mildew is never a night climate warning; scout 50 older leaves weekly.',
        metrics: { weeklyScoutLeaves: th.weeklyScoutLeaves.value }
      };
    }

    if (rule.id === 'tomato-gray-mold') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      const prunedHours = events.tomatoPrunedHoursAgo;
      const recentlyPruned = events.prunedWithin24h === true || (finite(prunedHours) && prunedHours >= 0 && prunedHours <= th.prunedWindowHours.value);
      let level = 'safe';
      let reason = 'Below gray mold wetness and VPD thresholds.';
      if (m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS) {
        level = 'bad';
        reason = `${m.effectiveWetHours} effective wet h (${m.wetHours} nominal WET) in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F vs ${th.badEffectiveWetHours.value} h bar.`;
      } else if (recentlyPruned && (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS || m.lowVpdHours >= th.watchLowVpdHours.value)) {
        level = 'bad';
        reason = `Freshly pruned within ${th.prunedWindowHours.value} h with ${m.effectiveWetHours} effective wet h and ${m.lowVpdHours} h VPD < ${SETTINGS.wetness.lowVpdKpa.value} kPa.`;
      } else if (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS || m.lowVpdHours >= th.watchLowVpdHours.value) {
        level = 'watch';
        reason = `${m.effectiveWetHours} effective wet h (${m.wetHours} nominal WET, ${m.lowVpdHours} h VPD < ${SETTINGS.wetness.lowVpdKpa.value} kPa) — borderline unless pruned within ${th.prunedWindowHours.value} h.`;
      }
      return { ...base, level, nightWarning: level !== 'safe', reason, metrics: { ...m, recentlyPruned } };
    }

    if (rule.id === 'tomato-leaf-mold') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      const nightQualifies = m.rh85Hours >= th.nightMinHours.value;
      const priorStreak = finite(prior.leafMoldStreakNights) && prior.leafMoldStreakNights > 0 ? Math.floor(prior.leafMoldStreakNights) : 0;
      const prior24h = finite(prior.prior24hRh85Hours) && prior.prior24hRh85Hours > 0 ? prior.prior24hRh85Hours : 0;
      const streakNights = nightQualifies ? priorStreak + 1 : 0;
      const cumulative48h = round(prior24h + m.rh85Hours, 1);
      const multiNightCumulative = prior24h > 0 && m.rh85Hours > 0 && cumulative48h >= th.cumulative48hHoursForBad.value - EPS;
      let level = 'safe';
      let reason = 'Below multi-night >= 85% RH leaf mold threshold; streak reset to 0.';
      if (streakNights >= th.consecutiveNightsForBad.value || multiNightCumulative) {
        level = 'bad';
        reason = streakNights >= th.consecutiveNightsForBad.value
          ? `Night ${streakNights} of consecutive >= ${th.rhMinPct.value}% RH streak (${m.rh85Hours} h tonight in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F).`
          : `${cumulative48h} cumulative h at >= ${th.rhMinPct.value}% RH over 48 h across multiple nights.`;
      } else if (nightQualifies) {
        level = 'watch';
        reason = `Night 1 of ${th.consecutiveNightsForBad.value} (${m.rh85Hours} h at >= ${th.rhMinPct.value}% RH); waiting for a second humid night before alerting.`;
      }
      return {
        ...base,
        level,
        nightWarning: level !== 'safe',
        reason,
        metrics: { rh85Hours: m.rh85Hours, nightQualifies, streakNights, cumulative48hHours: cumulative48h }
      };
    }

    if (rule.id === 'cucumber-downy-mildew') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      const heavySporulation = m.wetHours >= th.sporulationWetHours.value - EPS;
      let level = 'safe';
      let reason = 'Below cucumber downy mildew 2 h wetness threshold.';
      if (m.wetHours >= th.badNominalWetHours.value - EPS || m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS) {
        level = 'bad';
        reason = `${m.wetHours} nominal WET h (${m.effectiveWetHours} effective) in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F vs ${th.badNominalWetHours.value} h infection bar${heavySporulation ? ' (heavy sporulation window crossed)' : ''}.`;
      } else if (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS) {
        level = 'watch';
        reason = `${m.wetHours} nominal WET h (< ${th.badNominalWetHours.value} h), but ${m.effectiveWetHours} effective wet h inside the +${context.rhErrorPct}% sensor band.`;
      }
      return { ...base, level, nightWarning: level !== 'safe', reason, metrics: { ...m, heavySporulation } };
    }

    if (rule.id === 'lettuce-downy-mildew') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      const lingeringMorning = m.postSunriseWetHours >= th.postSunriseBadHours.value - EPS;
      let level = 'safe';
      let reason = 'Below lettuce downy mildew wetness threshold.';
      if (
        m.wetHours >= th.badNominalWetHours.value - EPS ||
        m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS ||
        (lingeringMorning && m.wetHours >= th.watchEffectiveWetHours.value - EPS)
      ) {
        level = 'bad';
        reason = `${m.wetHours} nominal WET h (${m.effectiveWetHours} effective, ${m.postSunriseWetHours} h post-sunrise) in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F.`;
      } else if (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS) {
        level = 'watch';
        reason = `${m.wetHours} nominal WET h and ${m.effectiveWetHours} effective wet h in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F.`;
      }
      return { ...base, level, nightWarning: level !== 'safe', reason, metrics: { ...m, lingeringMorning } };
    }

    if (rule.id === 'lettuce-gray-mold') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      let level = 'safe';
      let reason = 'Below gray mold threshold (borrowed from tomato gray mold).';
      if (m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS) {
        level = 'bad';
        reason = `${m.effectiveWetHours} effective wet h in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F (borrowed from tomato gray mold).`;
      } else if (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS) {
        level = 'watch';
        reason = `${m.effectiveWetHours} effective wet h in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F (borrowed from tomato gray mold).`;
      }
      return { ...base, level, nightWarning: level !== 'safe', reason, metrics: m };
    }

    if (rule.id === 'basil-downy-mildew') {
      const m = countInTempWindow(hours, th.tempInfectionF.value);
      const sp = countDarkSporulation(hours, th.tempSporulationF.value, th.sporulationDarkRhPct.value, th.sporulationWatchRhPct.value, context.rhErrorPct);
      const infectionBad = m.maxContinuousWetHours >= th.badContinuousWetHours.value - EPS || m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS;
      const sporulationBad = sp.nominal >= th.sporulationDarkHours.value - EPS;
      const infectionWatch = m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS;
      const sporulationWatch = sp.watchBand >= th.sporulationDarkHours.value - EPS;
      let level = 'safe';
      let reason = 'Below basil downy mildew infection and dark-sporulation thresholds.';
      if (infectionBad && sporulationBad) {
        level = 'bad';
        reason = `Crossed both infection (${m.maxContinuousWetHours} continuous WET h, ${m.effectiveWetHours} effective) and dark sporulation (${sp.nominal} dark h at >= ${th.sporulationDarkRhPct.value}% RH).`;
      } else if (infectionBad) {
        level = 'bad';
        reason = `Infection window crossed (${m.maxContinuousWetHours} continuous WET h, ${m.effectiveWetHours} effective in ${th.tempInfectionF.value[0]}–${th.tempInfectionF.value[1]} °F).`;
      } else if (sporulationBad) {
        level = 'bad';
        reason = `Dark sporulation crossed (${sp.nominal} dark h at >= ${th.sporulationDarkRhPct.value}% RH in ${th.tempSporulationF.value[0]}–${th.tempSporulationF.value[1]} °F).`;
      } else if (infectionWatch || sporulationWatch) {
        level = 'watch';
        reason = `${m.effectiveWetHours} effective wet h (${m.maxContinuousWetHours} continuous WET h, ${sp.nominal} dark h >= ${th.sporulationDarkRhPct.value}% RH, ${sp.watchBand} in sensor watch band).`;
      }
      return {
        ...base,
        level,
        nightWarning: level !== 'safe',
        reason,
        metrics: { ...m, darkSporulationHours: sp.nominal, darkSporulationWatchHours: sp.watchBand, infectionBad, sporulationBad }
      };
    }

    if (rule.id === 'basil-gray-mold') {
      const m = countInTempWindow(hours, th.tempActiveF.value);
      const cutHours = events.basilCutHoursAgo;
      const recentlyCut = events.basilCutWithin48h === true || (finite(cutHours) && cutHours >= 0 && cutHours <= th.postCutSusceptibleHours.value);
      let level = 'safe';
      let reason = 'Below gray mold threshold (borrowed from tomato gray mold).';
      if (m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS) {
        level = 'bad';
        reason = `${m.effectiveWetHours} effective wet h in ${th.tempActiveF.value[0]}–${th.tempActiveF.value[1]} °F (borrowed from tomato gray mold${recentlyCut ? '; elevated risk within 48 h of harvest cut' : ''}).`;
      } else if (recentlyCut && m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS) {
        level = 'watch';
        reason = `${m.effectiveWetHours} effective wet h within ${th.postCutSusceptibleHours.value} h of basil harvest cut (borrowed from tomato gray mold).`;
      }
      return { ...base, level, nightWarning: level !== 'safe', reason, metrics: { ...m, recentlyCut } };
    }

    return { ...base, level: 'safe', reason: 'Unknown disease rule.', metrics: {} };
  }

  /* ---------- Ranking and single-line evening speaking rule ---------- */
  const LEVEL_RANK = { bad: 2, watch: 1, safe: 0, 'weekly-scout': -1 };
  const RULE_ORDER = Object.keys(DISEASES);

  function pickTopRisk(risks) {
    const active = risks.filter(r => r.nightWarning && (r.level === 'bad' || r.level === 'watch'));
    if (!active.length) {
      return null;
    }
    const sorted = [...active].sort((a, b) => {
      const ld = LEVEL_RANK[b.level] - LEVEL_RANK[a.level];
      if (ld !== 0) {
        return ld;
      }
      if (a.borrowed !== b.borrowed) {
        return a.borrowed ? 1 : -1;
      }
      const sd = (a.spreadDays ? a.spreadDays[0] : 99) - (b.spreadDays ? b.spreadDays[0] : 99);
      if (sd !== 0) {
        return sd;
      }
      return RULE_ORDER.indexOf(a.id) - RULE_ORDER.indexOf(b.id);
    });
    return sorted[0];
  }

  function earliestScoutWindow(risks, minLevel) {
    const pick = risks.filter(r => r.nightWarning && LEVEL_RANK[r.level] >= LEVEL_RANK[minLevel] && Array.isArray(r.scoutDays));
    if (!pick.length) {
      return null;
    }
    const sorted = [...pick].sort((a, b) => a.scoutDays[0] - b.scoutDays[0] || a.scoutDays[1] - b.scoutDays[1]);
    return sorted[0].scoutDays;
  }

  function buildSpokenLine(houseName, topRisk, risks, counts, priorBorderline, dataQuality) {
    if (!topRisk) {
      return null;
    }
    const hasFastWatch = risks.some(r => r.level === 'watch' && r.fastWetLeaf);
    const consecutiveBorderline = priorBorderline + 1 >= SETTINGS.speaking.consecutiveBorderlineSpeakNights.value;
    if (topRisk.level === 'watch' && !hasFastWatch && !consecutiveBorderline) {
      return null;
    }
    const label = houseName || 'This house';
    const borrowTag = topRisk.borrowed ? ' (figures borrowed from tomato gray mold)' : '';
    const scout = earliestScoutWindow(risks, topRisk.level) || topRisk.scoutDays;
    const cutoff = SETTINGS.wetness.lastIrrigationCutoffHours.value;
    const tempSpan = counts.wetWindowTempRangeF ? ` (${counts.wetWindowTempRangeF[0]}–${counts.wetWindowTempRangeF[1]} °F)` : '';
    const missingTail = dataQuality.missingHours > 0 ? ` Note: ${dataQuality.missingNote}.` : '';
    const line = topRisk.level === 'bad'
      ? `${label}: ${topRisk.crop} ${topRisk.label.toLowerCase()} weather${borrowTag} — ${counts.wetHours} wet hours last night${tempSpan}. Stop watering ${cutoff} h before sunset, run dusk and sunrise heat-and-vent purges, keep circulation fans on, and scout in ${scout[0]}–${scout[1]} days.${missingTail}`
      : `${label}: borderline damp for ${topRisk.crop} ${topRisk.label.toLowerCase()}${borrowTag} (${counts.wetHours} h wet, ${counts.maybeHours} h near dew point) — run the dusk heat-and-vent purge tonight and keep circulation fans on.${missingTail}`;
    const borrowedRisks = risks
      .filter(r => r.borrowed && r.nightWarning)
      .map(r => ({ id: r.id, crop: r.crop, disease: r.disease, level: r.level, borrowedFrom: r.borrowedFrom }));
    return {
      count: 1,
      level: topRisk.level,
      house: label,
      diseaseId: topRisk.id,
      crop: topRisk.crop,
      disease: topRisk.disease,
      borrowed: topRisk.borrowed,
      borrowedFrom: topRisk.borrowedFrom,
      borrowedRisks,
      scoutDays: scout,
      action: topRisk.action,
      line
    };
  }

  /* ---------- Core entry point: judgeNight ---------- */
  function judgeNight(input) {
    const cfg = input || {};
    const method = METHODS.includes(cfg.method) ? cfg.method : 'wet_hours';
    const timeZone = typeof cfg.timeZone === 'string' && cfg.timeZone.trim() ? cfg.timeZone.trim() : DEFAULT_TIME_ZONE;
    const houseObj = cfg.house && typeof cfg.house === 'object' ? cfg.house : null;
    const houseName = houseObj ? (houseObj.name || houseObj.id || null) : (typeof cfg.house === 'string' ? cfg.house : null);
    const offsets = resolveOffsets(cfg.preset || houseObj || 'doublePolyHaf', cfg.offsets);
    const rhErrorPct = finite(cfg.rhErrorPct) ? cfg.rhErrorPct : SETTINGS.wetness.rhErrorPct.value;
    const rhShiftPct = finite(cfg.rhShiftPct) ? cfg.rhShiftPct : 0;
    const satCap = SETTINGS.wetness.saturationCapRh.value;
    const wetW = SETTINGS.wetness.wetWeight.value;
    const maybeW = SETTINGS.wetness.maybeWeight.value;
    const evapHrs = SETTINGS.wetness.evapCarryoverHours.value;
    const evapMinRh = SETTINGS.wetness.evapCarryoverMinRh.value;
    const lowVpdLim = SETTINGS.wetness.lowVpdKpa.value;
    const rh85Lim = SETTINGS.candidates.rh85_4h.minRh.value;
    const rh90Lim = SETTINGS.candidates.rh90_4h.minRh.value;
    const darkRh95Lim = DISEASES['basil-downy-mildew'].thresholds.sporulationDarkRhPct.value;
    const warmRate = SETTINGS.phases.sunriseWarmRateFPerHr.value;
    const duskHours = SETTINGS.phases.duskWindowHours.value;
    const sunriseHours = SETTINGS.phases.sunriseWindowHours.value;

    const flat = flattenReadings(cfg.readings).map(r => normalizeOne(r, timeZone)).filter(Boolean);
    const defaultSunset = finite(cfg.sunsetHour) ? clamp(Math.round(cfg.sunsetHour), 14, 22) : SETTINGS.phases.defaultSunsetHour.value;
    const defaultSunrise = finite(cfg.sunriseHour) ? clamp(Math.round(cfg.sunriseHour), 3, 9) : SETTINGS.phases.defaultSunriseHour.value;
    const eveningDate = isIsoDate(cfg.date) ? cfg.date : inferEveningDate(flat, defaultSunset, defaultSunrise + sunriseHours);
    const { sunsetHour, sunriseHour } = resolveSunHours(cfg, eveningDate);
    const grid = buildNightSlots(eveningDate, sunsetHour, sunriseHour, duskHours, sunriseHours, timeZone);

    let covered = true;
    let standingCrops = [];
    let crops = [];
    if (cfg.engine && cfg.gardenId) {
      const planDate = isIsoDate(cfg.planDate) ? cfg.planDate : eveningDate;
      const inHouse = cropsInHouse(cfg.engine, cfg.gardenId, planDate);
      covered = inHouse.covered;
      standingCrops = inHouse.standingCrops;
      crops = inHouse.modeledCrops;
    } else if (Array.isArray(cfg.crops)) {
      for (const rawCrop of cfg.crops) {
        const label = String(rawCrop || '').trim();
        if (label && !standingCrops.includes(label)) {
          standingCrops.push(label);
        }
        const key = matchTrackedCrop(label);
        if (key && !crops.includes(key)) {
          crops.push(key);
        }
      }
    }

    const prior = cfg.prior || {};
    const emptyPrior = { leafMoldStreakNights: 0, prior24hRh85Hours: 0, borderlineStreakNights: 0 };
    const baseUsedSettings = { offsets, rhErrorPct, rhShiftPct, final: false };
    const makeResult = fields => ({
      date: eveningDate,
      house: houseName,
      method,
      covered,
      standingCrops,
      crops,
      clockChange: grid.clockChange,
      hours: [],
      counts: null,
      risks: [],
      weeklyScouts: [],
      borrowedRisks: [],
      topRisk: null,
      wouldSpeak: false,
      spoken: null,
      sensorNote: null,
      nextPrior: emptyPrior,
      usedSettings: baseUsedSettings,
      ...fields
    });

    if (!covered) {
      return makeResult({
        covered: false,
        standingCrops: [],
        crops: [],
        status: 'not-covered',
        level: 'none',
        dataQuality: {
          status: 'not-applicable',
          expectedHours: grid.slots.length,
          observedHours: 0,
          missingHours: 0,
          missingSlots: [],
          silentGapHours: 0,
          sensorStuck: false,
          sensorIssue: null,
          missingNote: 'Outdoor or uncovered space: greenhouse disease-weather rule applies under cover only.'
        }
      });
    }

    // Bucket readings onto exact real hour slots (DST-safe)
    const buckets = grid.slots.map(() => ({ temps: [], rhs: [] }));
    const extraDayReadings = [];
    const ignoredNonexistentDst = [];
    const localUsed = new Map();
    const adjacentStartMs = grid.startMs - 12 * HOUR_MS;
    const adjacentEndMs = grid.endMs + 12 * HOUR_MS;

    for (const r of flat) {
      let targetIdx = -1;
      if (r.ms !== null) {
        if (r.ms >= grid.startMs && r.ms < grid.endMs + HOUR_MS) {
          targetIdx = Math.floor((r.ms - grid.startMs) / HOUR_MS);
          if (targetIdx < 0 || targetIdx >= grid.slots.length) {
            targetIdx = -1;
          }
        } else if (r.ms >= adjacentStartMs && r.ms <= adjacentEndMs && r.hour !== null && r.hour > grid.dayEndHour && r.hour < sunsetHour) {
          extraDayReadings.push(r);
        }
      } else if (r.hour !== null) {
        const matches = [];
        for (let i = 0; i < grid.slots.length; i++) {
          const s = grid.slots[i];
          if (s.hour !== r.hour) {
            continue;
          }
          if (r.date && s.date !== r.date) {
            continue;
          }
          matches.push(i);
        }
        if (matches.length === 1) {
          targetIdx = matches[0];
        } else if (matches.length > 1) {
          if (r.repeatIndex === 1) {
            targetIdx = matches[0];
          } else if (r.repeatIndex === 2) {
            targetIdx = matches[1];
          } else {
            const key = `${r.date || ''}:${r.hour}`;
            const count = localUsed.get(key) || 0;
            targetIdx = matches[Math.min(count, matches.length - 1)];
            localUsed.set(key, count + 1);
          }
        } else if (r.hour > grid.dayEndHour && r.hour < sunsetHour && (!r.date || r.date === eveningDate || r.date === grid.nextDate)) {
          extraDayReadings.push(r);
        } else if (grid.clockChange === 'spring-forward' && r.date === grid.nextDate) {
          ignoredNonexistentDst.push(`${pad2(r.hour)}:00`);
        }
      }
      if (targetIdx >= 0) {
        const b = buckets[targetIdx];
        if (r.tempF !== null) {
          b.temps.push(r.tempF);
        }
        if (r.rh !== null) {
          b.rhs.push(r.rh);
        }
      }
    }

    // Build hour-by-hour table using js/climate.js dewPoint() and vpd() exclusively
    const hours = [];
    let observedTempCount = 0;
    let observedRhCount = 0;
    let prevRow = null;
    let wetHours = 0;
    let maybeHours = 0;
    let evapLagHours = 0;
    let maxContinuousWet = 0;
    let curContinuousWet = 0;
    let rh85Hours = 0;
    let rh90Hours = 0;
    let darkRh95Hours = 0;
    let darkRh95BandHours = 0;
    let lowVpdHours = 0;
    let postSunriseWetHours = 0;
    let minWetTemp = Infinity;
    let maxWetTemp = -Infinity;

    for (let i = 0; i < grid.slots.length; i++) {
      const slot = grid.slots[i];
      const b = buckets[i];
      const tempF = b.temps.length ? round(b.temps.reduce((sum, v) => sum + v, 0) / b.temps.length, 1) : null;
      const rawRh = b.rhs.length ? round(b.rhs.reduce((sum, v) => sum + v, 0) / b.rhs.length, 1) : null;
      const rh = rawRh !== null ? round(clamp(rawRh + rhShiftPct, 1, 100), 1) : null;
      if (tempF !== null) {
        observedTempCount++;
      }
      if (rh !== null) {
        observedRhCount++;
      }
      if (tempF === null || rh === null) {
        hours.push({
          slot: slot.label,
          time: slot.time,
          date: slot.date,
          hour: slot.hour,
          ms: slot.ms,
          repeatIndex: slot.repeatIndex,
          phase: slot.phase,
          isDark: slot.isDark,
          isPostSunrise: slot.isPostSunrise,
          tempF,
          rh: null,
          dewPointF: null,
          dewPointMarginF: null,
          vpdKpa: null,
          leafOffsetF: null,
          leafTempF: null,
          marginNominalF: null,
          dewPointHighF: null,
          marginHighF: null,
          state: 'MISSING',
          stateLabel: 'MISSING',
          wetHours: 0,
          evapCarryoverHours: 0,
          missing: true,
          missingReason: tempF !== null ? 'no-humidity' : 'missing-reading'
        });
        prevRow = null;
        curContinuousWet = 0;
        continue;
      }

      const tempRise = prevRow && prevRow.tempF !== null ? round(tempF - prevRow.tempF, 2) : null;
      let leafOffsetF = offsets.nightF;
      if (slot.phase === 'dusk') {
        leafOffsetF = offsets.duskF;
      } else if (slot.phase === 'sunrise') {
        leafOffsetF = tempRise !== null && tempRise + EPS >= warmRate ? offsets.sunriseWarmingF : offsets.sunriseFlatF;
      } else if (slot.phase === 'day') {
        leafOffsetF = offsets.dayF;
      }

      const dewPointF = C.dewPoint(tempF, rh);
      const dewPointHighF = C.dewPoint(tempF, Math.min(100, rh + rhErrorPct));
      const vpdKpa = C.vpd(tempF, rh);
      const dewPointMarginF = round(tempF - dewPointF, 1);
      const leafTempF = round(tempF - leafOffsetF, 1);
      const marginNominalF = round(leafTempF - dewPointF, 1);
      const marginHighF = round(leafTempF - dewPointHighF, 1);

      let state = 'DRY';
      let stateLabel = 'DRY';
      let rowWet = 0;
      let rowEvap = 0;
      if (marginNominalF <= 0 || rh >= satCap - EPS) {
        state = 'WET';
        stateLabel = 'WET';
        rowWet = wetW;
        wetHours += wetW;
        curContinuousWet += wetW;
        if (curContinuousWet > maxContinuousWet) {
          maxContinuousWet = curContinuousWet;
        }
        if (slot.isPostSunrise) {
          postSunriseWetHours += wetW;
        }
        minWetTemp = Math.min(minWetTemp, tempF);
        maxWetTemp = Math.max(maxWetTemp, tempF);
      } else if (marginHighF <= 0) {
        state = 'MAYBE';
        stateLabel = 'MAYBE';
        rowWet = maybeW;
        maybeHours += 1;
        curContinuousWet = 0;
        minWetTemp = Math.min(minWetTemp, tempF);
        maxWetTemp = Math.max(maxWetTemp, tempF);
      } else {
        curContinuousWet = 0;
        if (prevRow && prevRow.state === 'WET' && rh >= evapMinRh - EPS) {
          rowEvap = evapHrs;
          evapLagHours += evapHrs;
          stateLabel = `DRY (evap +${evapHrs}h)`;
        }
      }

      if (rh >= rh85Lim - EPS) {
        rh85Hours += 1;
      }
      if (rh >= rh90Lim - EPS) {
        rh90Hours += 1;
      }
      if (slot.isDark) {
        if (rh >= darkRh95Lim - EPS) {
          darkRh95Hours += 1;
        }
        if (Math.min(100, rh + rhErrorPct) >= darkRh95Lim - EPS) {
          darkRh95BandHours += 1;
        }
      }
      if (vpdKpa !== null && vpdKpa < lowVpdLim - EPS) {
        lowVpdHours += 1;
      }

      const row = {
        slot: slot.label,
        time: slot.time,
        date: slot.date,
        hour: slot.hour,
        ms: slot.ms,
        repeatIndex: slot.repeatIndex,
        phase: slot.phase,
        isDark: slot.isDark,
        isPostSunrise: slot.isPostSunrise,
        tempF,
        rh,
        dewPointF,
        dewPointMarginF,
        vpdKpa,
        leafOffsetF,
        leafTempF,
        marginNominalF,
        dewPointHighF,
        marginHighF,
        state,
        stateLabel,
        wetHours: round(rowWet + rowEvap, 1),
        evapCarryoverHours: rowEvap,
        missing: false,
        missingReason: null
      };
      hours.push(row);
      prevRow = row;
    }

    const expectedHours = grid.slots.length;
    const missingRows = hours.filter(h => h.missing);
    const missingHours = missingRows.length;
    const observedHours = expectedHours - missingHours;
    const missingSlots = missingRows.map(h => h.slot);
    const gaps = maxMissingRun(hours);
    const stuckCheck = detectStuckHigh(hours, extraDayReadings);

    const counts = {
      wetHours: round(wetHours, 1),
      maybeHours,
      evapLagHours: round(evapLagHours, 1),
      effectiveWetHours: round(wetHours + maybeHours * maybeW + evapLagHours, 1),
      maxContinuousWetHours: round(maxContinuousWet, 1),
      rh85Hours,
      rh90Hours,
      darkRh95Hours,
      darkRh95BandHours,
      lowVpdHours,
      postSunriseWetHours: round(postSunriseWetHours, 1),
      wetWindowTempRangeF: minWetTemp <= maxWetTemp ? [round(minWetTemp, 1), round(maxWetTemp, 1)] : null
    };

    const clockNote = grid.clockChange === 'spring-forward'
      ? 'Spring-forward clock change (14-hour night; 02:00 does not exist).'
      : grid.clockChange === 'fall-back'
        ? 'Fall-back clock change (16-hour night with repeated 01:00).'
        : null;

    if (observedTempCount > 0 && observedRhCount === 0) {
      return makeResult({
        status: 'no-humidity-sensor',
        level: 'none',
        hours,
        counts,
        sensorNote: 'No humidity sensor',
        dataQuality: {
          status: 'no-humidity-sensor',
          expectedHours,
          observedHours: 0,
          missingHours: expectedHours,
          missingSlots,
          silentGapHours: gaps.maxGap,
          sensorStuck: false,
          sensorIssue: 'no-humidity-sensor',
          missingNote: 'No humidity sensor (0 valid humidity readings; never guessed from outside air).'
        }
      });
    }

    if (observedTempCount === 0 && observedRhCount === 0) {
      return makeResult({
        status: 'sensor-silent',
        level: 'unknown',
        hours,
        counts,
        sensorNote: `Sensor silent: no readings received for ${eveningDate}.`,
        dataQuality: {
          status: 'sensor-silent',
          expectedHours,
          observedHours: 0,
          missingHours: expectedHours,
          missingSlots,
          silentGapHours: expectedHours,
          sensorStuck: false,
          sensorIssue: 'silent',
          missingNote: `Sensor silent: 0 of ${expectedHours} hours received.${clockNote ? ` ${clockNote}` : ''}`
        }
      });
    }

    if (stuckCheck.stuck) {
      return makeResult({
        status: 'sensor-stuck',
        level: 'unknown',
        hours,
        counts,
        sensorNote: `Humidity sensor stuck at >= ${SETTINGS.sensorHealth.stuckHighRh.value}%: ${stuckCheck.reason} Check the sensor before trusting disease alerts.`,
        dataQuality: {
          status: 'sensor-stuck',
          expectedHours,
          observedHours,
          missingHours,
          missingSlots,
          silentGapHours: gaps.maxGap,
          sensorStuck: true,
          sensorIssue: 'stuck-high',
          missingNote: `${stuckCheck.reason}${missingHours > 0 ? ` ${missingHours} of ${expectedHours} hours missing (${missingSlots.join(', ')}).` : ''}`
        }
      });
    }

    const silentThreshold = SETTINGS.sensorHealth.silentMaxGapHours.value;
    const minShare = SETTINGS.sensorHealth.minCoverageShare.value;
    const coverageShare = expectedHours > 0 ? observedHours / expectedHours : 0;
    const hasSilentGap = gaps.maxGap >= silentThreshold;
    const trailingSilent = gaps.trailingGap >= silentThreshold && gaps.lastObserved !== null;
    let missingNote = null;
    if (missingHours > 0) {
      const slotList = missingSlots.length <= 6 ? missingSlots.join(', ') : `${missingSlots[0]}–${missingSlots[missingSlots.length - 1]}`;
      missingNote = trailingSilent
        ? `Sensor went silent after ${gaps.lastObserved.slot} (${missingHours} of ${expectedHours} hours missing: ${slotList})`
        : `${missingHours} of ${expectedHours} hours missing (${slotList})`;
      if (grid.clockChange === 'fall-back' && missingSlots.some(s => s.includes('(2nd)'))) {
        missingNote += ' during fall-back clock change';
      }
    } else if (ignoredNonexistentDst.length > 0) {
      missingNote = `Ignored nonexistent spring-forward hour (${ignoredNonexistentDst.join(', ')}).`;
    }

    const dataQuality = {
      status: missingHours === 0 ? 'complete' : coverageShare < minShare ? (trailingSilent ? 'sensor-silent' : 'insufficient') : 'partial',
      expectedHours,
      observedHours,
      missingHours,
      missingSlots,
      silentGapHours: gaps.maxGap,
      sensorStuck: false,
      sensorIssue: trailingSilent ? 'silent-after' : hasSilentGap ? 'silent-gap' : null,
      missingNote
    };

    if (!crops.length) {
      return makeResult({
        crops: [],
        status: standingCrops.length ? 'no-modeled-crop' : 'no-crop',
        level: 'none',
        dataQuality,
        hours,
        counts,
        sensorNote: dataQuality.sensorIssue ? missingNote : null
      });
    }

    if (method === 'rh85_4h' || method === 'rh90_4h') {
      const cand = SETTINGS.candidates[method];
      const minRh = cand.minRh.value;
      const minHrs = cand.minHours.value;
      const hitHours = method === 'rh85_4h' ? counts.rh85Hours : counts.rh90Hours;
      const crossed = hitHours >= minHrs;
      const incompleteQuiet = !crossed && coverageShare < minShare;
      const status = incompleteQuiet ? (trailingSilent ? 'sensor-silent' : 'incomplete') : crossed ? 'bad' : 'safe';
      const level = incompleteQuiet ? 'unknown' : crossed ? 'bad' : 'safe';
      const label = houseName || 'This house';
      const spoken = crossed
        ? {
            count: 1,
            level: 'bad',
            house: label,
            diseaseId: null,
            crop: null,
            disease: method,
            borrowed: false,
            borrowedFrom: null,
            scoutDays: null,
            action: null,
            line: `${label}: humidity was >= ${minRh}% for ${hitHours} hours last night (candidate threshold ${minHrs} h).${missingNote ? ` Note: ${missingNote}.` : ''}`
          }
        : null;
      return makeResult({
        status,
        level,
        dataQuality,
        hours,
        counts,
        wouldSpeak: crossed,
        spoken,
        sensorNote: dataQuality.sensorIssue ? missingNote : null,
        usedSettings: { ...baseUsedSettings, candidate: { minRh, minHours: minHrs } }
      });
    }

    const activeRules = Object.values(DISEASES).filter(rule => crops.includes(rule.crop));
    const risks = activeRules.map(rule => evaluateDisease(rule, hours, { prior, events: cfg.events, rhErrorPct }));
    const weeklyScouts = risks.filter(r => r.weeklyScout);
    const borrowedRisks = risks
      .filter(r => r.borrowed && r.nightWarning)
      .map(r => ({
        id: r.id,
        crop: r.crop,
        disease: r.disease,
        level: r.level,
        borrowedFrom: r.borrowedFrom,
        borrowedNote: r.borrowedNote
      }));
    const topRisk = pickTopRisk(risks);

    const leafMold = risks.find(r => r.id === 'tomato-leaf-mold');
    const priorBorderline = finite(prior.borderlineStreakNights) && prior.borderlineStreakNights > 0 ? Math.floor(prior.borderlineStreakNights) : 0;
    const isBorderlineOrWorse = topRisk !== null && (topRisk.level === 'watch' || topRisk.level === 'bad');
    const nextPrior = {
      leafMoldStreakNights: leafMold ? leafMold.metrics.streakNights : 0,
      prior24hRh85Hours: leafMold ? leafMold.metrics.rh85Hours : 0,
      borderlineStreakNights: isBorderlineOrWorse ? priorBorderline + 1 : 0
    };

    const incompleteQuiet = (!topRisk || topRisk.level !== 'bad') && coverageShare < minShare;
    let status = 'safe';
    let level = 'safe';
    let spoken = null;
    if (incompleteQuiet) {
      status = trailingSilent ? 'sensor-silent' : 'incomplete';
      level = 'unknown';
    } else if (topRisk) {
      status = topRisk.level;
      level = topRisk.level;
      spoken = buildSpokenLine(houseName, topRisk, risks, counts, priorBorderline, dataQuality);
    }

    return makeResult({
      status,
      level,
      dataQuality,
      hours,
      counts,
      risks,
      weeklyScouts,
      borrowedRisks,
      topRisk,
      wouldSpeak: spoken !== null,
      spoken,
      sensorNote: dataQuality.sensorIssue ? missingNote : null,
      nextPrior
    });
  }

  /* ---------- Sensor error sensitivity check (-delta, 0, +delta) ---------- */
  function sensorSensitivity(input, deltaPct) {
    const delta = finite(deltaPct) ? Math.abs(deltaPct) : SETTINGS.wetness.rhErrorPct.value;
    const base = judgeNight({ ...input, rhShiftPct: 0 });
    const minus = judgeNight({ ...input, rhShiftPct: -delta });
    const plus = judgeNight({ ...input, rhShiftPct: delta });
    const changedOnMinus = minus.level !== base.level || minus.wouldSpeak !== base.wouldSpeak;
    const changedOnPlus = plus.level !== base.level || plus.wouldSpeak !== base.wouldSpeak;
    return { deltaPct: delta, base, minus, plus, changedOnMinus, changedOnPlus, changed: changedOnMinus || changedOnPlus };
  }

  /* ---------- Group flat multi-day readings into nights for calibration ---------- */
  function groupReadingsByNight(rawReadings, options) {
    const cfg = options || {};
    const timeZone = typeof cfg.timeZone === 'string' && cfg.timeZone.trim() ? cfg.timeZone.trim() : DEFAULT_TIME_ZONE;
    const sunsetHour = finite(cfg.sunsetHour) ? clamp(Math.round(cfg.sunsetHour), 14, 22) : SETTINGS.phases.defaultSunsetHour.value;
    const sunriseHour = finite(cfg.sunriseHour) ? clamp(Math.round(cfg.sunriseHour), 3, 9) : SETTINGS.phases.defaultSunriseHour.value;
    const dayEndHour = sunriseHour + SETTINGS.phases.sunriseWindowHours.value;

    const flat = flattenReadings(rawReadings);
    const byNight = new Map();
    const middayByNight = new Map();
    const ensure = (map, date) => {
      if (!map.has(date)) {
        map.set(date, []);
      }
      return map.get(date);
    };

    for (const raw of flat) {
      const norm = normalizeOne(raw, timeZone);
      if (!norm || !isIsoDate(norm.date) || norm.hour === null) {
        continue;
      }
      if (norm.hour >= sunsetHour) {
        ensure(byNight, norm.date).push(raw);
      } else if (norm.hour <= dayEndHour) {
        ensure(byNight, addIsoDays(norm.date, -1)).push(raw);
      } else {
        ensure(middayByNight, addIsoDays(norm.date, -1)).push(raw);
      }
    }

    for (const [date, readings] of byNight.entries()) {
      const extra = middayByNight.get(date);
      if (extra) {
        readings.push(...extra);
      }
    }

    return [...byNight.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, readings]) => ({ date, readings }));
  }

  /* ---------- Three-way comparison & monthly spoken-night counts ---------- */
  function compareMethods(nightsOrReadings, options) {
    const cfg = options || {};
    const isNightList = Array.isArray(nightsOrReadings) &&
      nightsOrReadings.length > 0 &&
      nightsOrReadings.every(x => x && typeof x === 'object' && Array.isArray(x.readings));
    const list = isNightList
      ? [...nightsOrReadings].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
      : groupReadingsByNight(nightsOrReadings, cfg);

    const byMonth = {};
    const totals = {
      nights: 0,
      validNights: 0,
      skippedNights: 0,
      rh85_4h: { spokenNights: 0 },
      rh90_4h: { spokenNights: 0 },
      wet_hours: { spokenNights: 0, badNights: 0, watchNights: 0 }
    };
    const nights = [];
    let prior = null;
    let prevDate = null;

    for (const item of list) {
      const date = item.date;
      if (prevDate && isIsoDate(prevDate) && isIsoDate(date) && isoDayDiff(prevDate, date) !== 1) {
        prior = null;
      }
      const baseInput = {
        ...cfg,
        date,
        readings: item.readings,
        events: item.events || cfg.events,
        crops: item.crops || cfg.crops
      };
      const r85 = judgeNight({ ...baseInput, method: 'rh85_4h' });
      const r90 = judgeNight({ ...baseInput, method: 'rh90_4h' });
      const rWet = judgeNight({ ...baseInput, method: 'wet_hours', prior: prior || undefined });
      prior = rWet.nextPrior;
      prevDate = date;

      const resolvedDate = rWet.date;
      const month = resolvedDate.slice(0, 7);
      if (!byMonth[month]) {
        byMonth[month] = {
          nights: 0,
          validNights: 0,
          skippedNights: 0,
          rh85_4h: { spokenNights: 0, share: 0 },
          rh90_4h: { spokenNights: 0, share: 0 },
          wet_hours: { spokenNights: 0, badNights: 0, watchNights: 0, share: 0 }
        };
      }
      const m = byMonth[month];
      m.nights += 1;
      totals.nights += 1;

      const skipped = ['no-humidity-sensor', 'sensor-silent', 'sensor-stuck', 'no-crop', 'no-modeled-crop', 'not-covered'].includes(rWet.status);
      if (skipped) {
        m.skippedNights += 1;
        totals.skippedNights += 1;
      } else {
        m.validNights += 1;
        totals.validNights += 1;
      }

      if (r85.wouldSpeak) {
        m.rh85_4h.spokenNights += 1;
        totals.rh85_4h.spokenNights += 1;
      }
      if (r90.wouldSpeak) {
        m.rh90_4h.spokenNights += 1;
        totals.rh90_4h.spokenNights += 1;
      }
      if (rWet.wouldSpeak) {
        m.wet_hours.spokenNights += 1;
        totals.wet_hours.spokenNights += 1;
        if (rWet.spoken && rWet.spoken.level === 'bad') {
          m.wet_hours.badNights += 1;
          totals.wet_hours.badNights += 1;
        } else if (rWet.spoken && rWet.spoken.level === 'watch') {
          m.wet_hours.watchNights += 1;
          totals.wet_hours.watchNights += 1;
        }
      }

      nights.push({
        date: resolvedDate,
        month,
        rh85_4h: { wouldSpeak: r85.wouldSpeak, status: r85.status, rh85Hours: r85.counts ? r85.counts.rh85Hours : 0 },
        rh90_4h: { wouldSpeak: r90.wouldSpeak, status: r90.status, rh90Hours: r90.counts ? r90.counts.rh90Hours : 0 },
        wet_hours: {
          wouldSpeak: rWet.wouldSpeak,
          status: rWet.status,
          level: rWet.level,
          effectiveWetHours: rWet.counts ? rWet.counts.effectiveWetHours : 0,
          topDisease: rWet.topRisk ? rWet.topRisk.id : null,
          spoken: rWet.spoken
        }
      });
    }

    for (const m of Object.values(byMonth)) {
      const denom = m.validNights || 0;
      m.rh85_4h.share = denom ? round(m.rh85_4h.spokenNights / denom, 2) : 0;
      m.rh90_4h.share = denom ? round(m.rh90_4h.spokenNights / denom, 2) : 0;
      m.wet_hours.share = denom ? round(m.wet_hours.spokenNights / denom, 2) : 0;
    }

    return { methods: [...METHODS], nightsAnalyzed: totals.nights, byMonth, totals, nights };
  }

  const api = {
    SOURCES,
    SETTINGS,
    DISEASES,
    METHODS,
    TRACKED_CROPS,
    FAST_WET_CROPS,
    cropsInHouse,
    resolveOffsets,
    judgeNight,
    sensorSensitivity,
    compareMethods
  };

  if (node) {
    module.exports = api;
  } else {
    root.LRFDiseaseWeather = api;
  }
})(typeof window === 'object' ? window : globalThis);
