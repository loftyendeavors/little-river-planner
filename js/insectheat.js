/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* When five field insects are due, by the heat of the season (#1307). Rules only: no screen, no network, nothing saved.
 *
 * An insect that winters here comes out once the season has given it a certain heat. A day's heat is the middle of its high and low, less the
 * temperature the insect starts to grow at, and never less than nothing; the days are added up from January 1. What is known is the days already
 * read and those the weather service forecasts. For every other day, each past season at Hyannis airport lends its own, and so gives a date of its
 * own: the earliest, the latest and the middle of them are the answer. A day nobody read is filled the same way, and so widens the dates.
 *
 *   daysOf(read, ahead, timeZone)          a day's high and low from hours: [{ date, hiF, loF }]
 *   due({ today, days, past })             every flight of every insect, by date: { insect, event, from, likely, to, by }, and first: the day the first
 *                                          flies come, for a flight a row cover keeps out
 *   heat({ today, days }, baseF)           the heat so far, and how many days of it were not read
 *   bedsAt(eng, line)                      the plantings an insect feeds on that stand in the ground on those dates
 *   seasonsNear(place)                     the past seasons, for a farm near enough to Hyannis; null elsewhere
 *
 * A date says that the heat is there, never that the insect is.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const UMASS = 'https://www.umass.edu/agriculture-food-environment/vegetable/fact-sheets/';

  /* Where each figure stands. Every page was opened on December 31, 2026. `second` is another source for the first flight, and what it says. */
  const SOURCES = {
    peaks: { name: 'UMass: seedcorn maggot, with the peak flights of the three maggot flies', url: UMASS + 'seedcorn-maggot' },
    borer: { name: 'UMass: European corn borer', url: UMASS + 'european-corn-borer' },
    miner: { name: 'Cornell: allium leafminer', url: 'https://cals.cornell.edu/integrated-pest-management/outreach-education/fact-sheets/allium-leafminer' }
  };
  /* A crop's family is typed by hand and may be left empty; then its name says. One of another family is another crop, whatever it is called. */
  const kin = (family, words) => c => (typed => (typed ? family.test(typed) : words.test(c.name || '')))(String(c.family || '').trim().toLowerCase());
  const called = words => c => words.test(c.name || ''), either = (...tests) => c => tests.some(t => t(c));
  const LEGUME = kin(/^(legum|faba|bean|pea\b)/, /\b(beans?|peas?|edamame)\b/i), ALLIUM = kin(/^(alli|onion)/, /\b(onions?|shallots?|leeks?|garlic|scallions?|chives?|ramps?)\b/i);
  const BRASSICA = kin(/^(brassic|crucifer|cabbage|mustard)/, /\b(cabbages?|kales?|collards?|broccoli|broccolini|cauliflowers?|brussels|kohlrabis?|radish(es)?|daikons?|turnips?|rutabagas?|arugula|mustards?|mizuna|tatsoi|komatsuna|(bok|pak) cho[iy]|stock)\b/i);
  const ONION = c => ALLIUM(c) && /\bonions?\b/i.test(c.name || '');
  const NIGHTSHADE = kin(/^(solan|nightshade)/, /./), HOT = called(/\b(peppers?|shishitos?|habaneros?|poblanos?)\b|\bjalape/i), CORN = called(/\bcorn\b(?! salad)/i);
  const PEPPER = c => NIGHTSHADE(c) && HOT(c);
  /* sums: degree days °F from January 1 over baseF. on: the crops it feeds on; a flight that feeds on others says so itself.
   * cover: a row cover keeps its first flight off a bed. It has to be on before the first flies, which come before the peak: at a sum of their own, or
   * so many days ahead. Seedcorn maggot has none: a cover helps only where its flies come from elsewhere (UMass), and what winters in a bed isn't known. */
  const INSECTS = [
    { id: 'seedcorn-maggot', name: 'Seedcorn maggot', baseF: 40, source: 'peaks', second: 'UC IPM: half are out at 342 over 39 °F',
      // it feeds on seed and young seedlings: of corn, beans and peas most, and early on of onions too (UMass)
      on: either(LEGUME, CORN),
      sums: [['peak-1', 'First flight peaks', 360, either(LEGUME, CORN, ONION)], ['peak-2', 'Second flight peaks', 1080], ['peak-3', 'Third flight peaks', 1800]] },
    { id: 'cabbage-maggot', name: 'Cabbage maggot', baseF: 40, source: 'peaks', second: 'UC IPM: the first flies at 300 over 43 °F',
      on: BRASSICA,
      cover: { sum: 290, kin: 'brassicas' },   // UMass, cabbage root maggot: the first are out at 161 over 4 °C, on the scale of the peak's 452
      sums: [['peak-1', 'First flight peaks', 452], ['peak-2', 'Second flight peaks', 1261], ['peak-3', 'Third flight peaks', 2176], ['peak-4', 'Fourth flight peaks', 3014]] },
    { id: 'onion-maggot', name: 'Onion maggot', baseF: 40, source: 'peaks', second: 'Wisconsin: 680, 1,950 and 3,230 over 40 °F',
      on: ALLIUM,
      cover: { days: 14, kin: 'onions or garlic' },     // Cornell, onion maggot: the flight peaks about two weeks after the first flies
      sums: [['peak-1', 'First flight peaks', 735], ['peak-2', 'Second flight peaks', 1752], ['peak-3', 'Third flight peaks', 2975]] },
    { id: 'corn-borer', name: 'European corn borer', baseF: 50, source: 'borer', second: 'Wisconsin: the first moths at 375 over 50 °F',
      // the first flight's young harm corn alone, by UMass; the second's peppers, beans and potatoes too
      on: either(CORN, PEPPER, called(/\bbeans?\b/i), called(/(?<!sweet )\bpotato(es)?\b/i)),
      sums: [['flight-1', 'First flight starts', 374, CORN], ['peak-1', 'First flight peaks', 631, CORN], ['flight-2', 'Second flight starts', 1400], ['hatch-2', 'Second flight’s eggs hatch', 1550]] },
    { id: 'allium-leafminer', name: 'Allium leafminer', baseF: 33.8, source: 'miner', second: 'Penn State: 350 in Celsius over 1 °C, the same figure',
      // UMass asked for any sign of it east of Worcester County in May 2026
      unknownHere: true,
      on: ALLIUM,
      sums: [['flight-1', 'Spring flight starts', 630]] }
  ].map(x => ({ ...x, source: SOURCES[x.source], events: x.sums.map(([id, name, sum, on]) => ({ id, name, sum, on: on || x.on })) }));

  /* January 1 to September 30 at Hyannis airport (USW00094720): a day's high + low in whole °F, two base-36 digits, 0 for less than nothing.
     Made by docs/data/pests-and-diseases/replay/hyannis_seasons.py from NOAA's daily record. */
  const HYANNIS = {
    2015: '1m1w202r1y0y0x0u1k0y1a201o1p1p1l1525241u1j1s1o1y1w1l1b141g1q121a1i0s141f0r1c1t1u1u1n1k0z0u0x0i151m140m0t20150w1e1g0s0x0z1q1j211l0y0w1j1u1u2d1z1o231x1u271j1h1e1t1n1e1m1u2k281y1v1x241v1y2i2h2c2a2g2c252i2u2h2k2y2t2g2t2x2i2l352p2h2e2f2d2r2n2q2o2g2l2j373f393c37333l3t3m342w363c3m3731352z3b303d3j3q3m3l3m3t3k2z2s2s2t3135363h3o3n3x40403s383o39353t3f3u3x3s3x3n3h3d3k3j3s3w3u3s3n3n3z3x463s3r4446463x473e3j3z4d4l4b403w3v3n3q47494a4e4a434c4f4645403w3u3k3n3v453y3v46494c4e4a454b40474546493y3u3s464f3z414a3o3j3f424f4e463n3l3p3m3z403v3v3y3v3f3f37393a30323i3u3q',
    2016: '261t201q121f1s1y272l231i1j1e1w2d211i191j1k1g1u1k1n29211m23202j2o22292q1y1h1t1v1r1n190w0p040z2j261v1w2c2m1z1t2m2n1x1n2f2m2a281j1r1n1n1t292p2z2c242q2e2j2e2t2k1x1y21272u2e2p26262j2m2830322r211o1k212u2j22272o2p28272i2h2e2o2g2h2x3i2y2i2l2g2d2n2l2k2f2u2m2m2i2t2r2z2z2p3434343k312v352z313932323c323g3r3m3y3e3i3s3l373g3q3h3z3q3k3d3d3i3u3j3l3u3r3m3i3l3n423p3w3t3k3e3v3z42433y3v3q45404d463p3l3n3h3y41444e4c4b4f3y3u3x4d4c45464k4d4e4a45413y3r3t3m3o4b4a443y454j4k464h4b474743493y40413s43494b423v4a3t483w3n3m3q3o4443404g47413h3o4137363c4740413r3p3q352z2y3n3e3a3c',
    2017: '251u2k2e1t1n1k170q1g2j2p2a1k1j1l1y292a282h2e262h292i2a23201n1g1v1v1k1h1q1u1w2q1l111o1x1w1i1o1q2b282u25262g2m30322c202f2r2d1o14181k1x2q2q1v151217251h1n1p1o2121251u1n1v26222d2a2b292225282e2d2a2l2o2g2r2u362y2m2h2n3c3k2c262r2k2i2r2q2v31383e3n332x332z2x2y38322s2h2r2t2m2s2v2u3j3l423w2w2v323937353533322u34373i3f333a342v2v2w3i3r3x4a4d3i373h3n3s3v3t3v3v40493v3t3m3l3w41434b4d413v3j3o3x434348493v3m3s4040454d4c4f4a3q3i3i3o3m453q3j3j484541423z3z3s3k3t3v3u3q433t40413y3w47413x473z3t3p3j3h3g3e3d3o3e373f3p40413r3j3c3d3i3o3p40403x3w3w3v3p3g3f3h3v3u413y3o3735',
    2018: '0h0q131w0z0m0q1u221p2b2l2b1e1n1q1w1o1m26231w2l201i1g252e261p1f261h1528231k201n1i2e2p2b1q272c2i1w1w2024292d222q2c2h272i2s2f2726242229261x272120201w221u1x1f1o1n212022222121222e2b2q2i2m1u1v2o24222g24201x1x2i2t2p252k2l2f2a2f2h2j2l2i2w312r332r2g2r3o3l3l3k3231323433392s2z353i37382t2v3h3i3e3j373l3w38313t3j3e3q3r312u3837363k3p3e393c3n3y3a3t3u3z3s3l3t3r3g3n3e3h3t3u48494g434a4g4f413q3i3n483p3r3p3o3z474b3u3t3q3j40474a4c494b49484345444k4k4a4a4h4i4g4g4c3z43444b494h47483t3v3u443o3q3p3q4d4h4m4f3q3p3q4a4b404f3v3o3e3h42413q3s3n3o3q3z3m3h3f3m37323d413k393d3d',
    2019: '2q1p2c222f231h222c1s1g1b1f1q1g1l1g1r1t1x0k0z1m2k1r1h1u1y1y1h0o0z1a1u2e2n25282a1o1m1r1t2c1x27261p1r1g1e251z1x27211i1714181w1u1x1b1a161a1o1z2c241x2b2s2i1z1t1s1y272e2b2a2b1v1x202q2o2r231w2o2m262q2d2m2g2b282l313b302v2t2i383d312w2p332q2x2w2p2q2e2i2s2q2y2r2m2q2v2p31332o2q2k2s333a3c363l3h382x3e363p3j3532323k3h3f3m393p3r3m38393i3v3l3d3j3s3s3r3n3k3l3j3u3x423t3r3t40423x3x4446473z4e3n3q45484148484g46414e42474q4q4c3v3t3y3w3u3z4i4j4i4842444b433v414a47423t44453t3v3u3y4b4d49484i3y3s3k3i3f3t3v3v3r3m3n3q3w3f3b3i3q3j3l433h383j403g3a31303b3s3n433x3f3f3g3g3e36',
    2020: '26222l2i1z1m1y252c2j2q2x2a2827251e1g261g1b1b1q20282a23271r1k1n2420222621292g1v1r2i2g29291n1d251z24291o1e1v242c2l2k2d1u1r1l1w2u2g2f271z282s2x2l262r2p1z1w2b2d2k2p2e1p242g2d292k292j2d21242e2i25282q2v2a2g2k2l2a322w2b232d242k2c252c2d2k2n2m2f2d2q2p343a343g2n2i2u2y2i2n2x2w2s303f3b2u35332u2q3o3835383m3p3r3s3u3d38393q3x3t3t3i3o3p3o3y3u3k3k3b3j3k3s4549484244434444414242423w4a423z3x3u3r4a4e474b4h4d453m3r3o464d4m4l4c4l47494s4q4v4h4i4246474o4f4e453w42484g4h4j4745413p3m3z3w3p3y48434d4g3t3r3x413t3h3k3v3z4b3u3t3p3r3z403j3b3e3p31373r3f2u33343b3r3t3s3i3p3y3w3t',
    2021: '1w2i272a2423221s1y1o1q1s2127272k29271z1v1o1w1k1h1n1u221o1010181x271y1v1z251v1b1b1e1i151m1z222k1p1q1u1o1a1l262a2d1w2c242c1e1y211p1n1e1k2l1z2n312b211a1i242f1u1z2c282o2j35312q2q2j232x2o1x1z2a2k2p2k2l2q2u2r2j2i2i2i2e2g2r2v2x2t2c2p322p2r2x322z372w34382t2t2x2t2p312z343030393f3j3e3n3d35303i3y2z383o3z302l2s313i3l3f3j3t4b4140483l323f3p3p3r3k3d3o42443z413h3e3s434a4c4g4h4e3o3d3b3l484b3w433p3r3u3r3x474d4d4c4347463y3w3s3t4b473j3m4442403y3v3s3y4649463y434c4h4i4l3r3r3s474a494747484a4f4g4h3w3t434d3x3u3l3u3r423o3u3x3t3n413r3o443x413t3a3c3g3z43413u3q3i3v3637',
    2022: '2q2k1z1l2h2a1q181w1w0x1f2021151d2h1r1s241i1d1g1q261h1e211g0w0v1g222e291i1i222c1z28242q241c131h2o2g1p1l2g2a2t1v1t1k1j1i1o211y1h1s2o2v2c1z2423251p2a2u2m2j2s2p322u2i252k2m2l2h201y2c2y2v2k292m2g2m2v2w2p2p2t302t2t342x2j2e2u2k2g312j2h2l2s2w2m2l2p2t2g2u2u342w2p2q2r2v2q383e3s3i3d3j3d2z333n3t3c2w2u2z3l3i3n3r3w3c3h3b3e3h3g3r3w3p3s3r3x423x3g3c3t3n323c3b3l3i3h3x3z403s3o3t46463z433v3z3o3u3q3n3w454c454241484c4j4i4f4m4p4l4g4541444m4840434c4d4d4m4o4p4m4i423w3w3r3q3q3x3w4549474040454d4a4b3x3x3x4e453y3g3g3s413n3s3t3r3w453u433z3m3e38413w3m3j3p3138373t3i3c3534',
    2023: '2q26282m2i29241p1z1y1s272o271w1u212k25251t22291x202i1t2025291y1c1h0w0x1j231s27262w1v1z2421232t2b1o212l2a26231t151f1q1v222h26221z2e1z24232421262026232e2a291w1x2f282n27202f271x2320202p2f1z2w2i2s2q25242i2y343c3q3a2v2u2x2l2k2k2o2r2u2t2d2e2l2m2w312z2q2k2m3a3g3e2p2u3d3k3f2u333g2t2o303b3e2t2t2o3434333i302w353m3l2v2s2x3e363534373h3q3k3o3p3r3f3f3c353b3b3o3w3y403v3w3x3v3y3x45413y454044403s44474a4245474c484e433v44464143444c4f453p3t3m3j3k3y423w3v424544433t44443u3t3q3y3l40493j3h3h3m403s3q3t423g3d3e403z40434e494a4343403x3q3j3i3n3m3o3g3c3c393c3c303134353b',
    2024: '1o1m1q1x1i1j1w1m1s2l25282l1x1f1u1b1f1j10121i21212h2a1z211x1k1m1z231v1s1u1t1r1r1s29241z1t1i1m1q1l1e1j1c1f1i291t1i242h2o251p2a2k2g2g2i2i1x1x2m262h2f2h2i2f2q2c262a1w1s2f1w24252d2k2d2h2f2726292a2824242g2q2m2r2w2t2t2z2x2o2l2m2p2f2d282h24272g2r312t2l2m2j2j2m393c2y2y2q2j2k2v343b37382u2t2y323l3h3m3b3l3h3o3l36393m3j3l3c3p3j3t3k3e3j3f3h3p3w3g3c3n414445433w3y4042433w3g3f413t3n3o3x41444a4d4a4b484b464c4b4j4f4e3z4245423y3n3z3y3z3t3r48494e4d4h4e4a3z3k3j42443x3s3u3u3q3q3p3w3y3n3g3n3q3v3w3v3p473f3c3o3z3n3c3d3b3t3n3b3b3o3f3d3i3p3i3a3f3p3o3e3a3e383b3h3j3n3k3a37',
    2025: '2e251u1k1o1c181d191n1n1g1r1m1f1b1e1n231c0z0w1519161o1l1r231a1t1n1h1w1w151c1x1l1h1e131t251n1g241o181c1e1m1f1z1u2c2i2a25221d141q2i2f21221w2c26252029292o2k28262e2c2f1t202d27222b2a262m2h222i2t252l2e231y1z2e25272o2p2j2o2d312x2f332s2s3g322x3938332n373d3i3f3c383e3635362u373d3h3i3h3m352x2q2p2t3132363e3l383f3b37363g3r3z3w3l3i3c3e3t413l3b3e3e3k3n43443y43484i4i3r3o3o403v4444443p3n47484h413u3u3r3u404c4f4h3v3s423n3j3l464d3q3k464i4i403h3k3l3o3r3t3n3k3g3o4c4b43483v3t49383b3c3j3j3q3y413x3k3f3w3n3h3j3m3d3c3z443r3g3a3h3m3j333k3k3f3i3n3v3a2z3b3m3n3q433q3r3p3i',
    2026: '1e131b1d1h1y221v222f2b1v1y2l291h1w1p1n1b1b251h0q161g0y0y100o0u1h13191813141b0r181d211o1i1c1i1s1m1x1s1o1o1m1m1d1b1r1q1w1s1218231v22282c2o2k2m2g1u2e212p2d1j1m282c232223292q241n1w2p2t2o282n2o2l29271u1w2e2l2c2u3d3f362w2l2k282b2f2n29262l2t2j2o2t2y2q2g2r3539302r2q392v2p2x322s313r3g3r3y3830302y3e3n3u3g372w382o2v3f3k3v3o3v3i3q3s4045443y423r3m3s3z3v3q3m3n3y3s3v3w3v3s3l484g4o4m423o3l3p45483v3s3r494c433x3t3r3m40423q3p3n3r3v433u3o3x454845403y4d4j4g4h454f4444423p3q3x3x40443r3v40433y3v3u483x3z3s3l3o3y3x3n3c3o3s3q483l3d3n3o353b3s3o3a373a3b3b3b37383q3j3a3i',
  };
  const AIRPORT = { lat: 41.6719, lon: -70.2697 };
  const NEAR = 15;         // miles. A choice: New Bedford, 35 miles off, had a sixth more heat by May 20, 2026
  const HOURS = 22;        // a day with fewer of its hours read may have missed its high or its low
  const LAST = '10-01';    // the past seasons' days end here, and every flight above comes before it

  /** A day that is none would be counted from for ever, so it is refused. */
  function yearOf(today) {
    if (!/^\d{4}-\d\d-\d\d$/.test(today) || E.d2s(E.s2d(today)) !== today) throw Error(`insectheat needs a day, not "${today}".`);
    return today.slice(0, 4);
  }
  const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n));
  const between = (v, low, high) => typeof v === 'number' && v >= low && v <= high;
  const heatOf = (middle, baseF) => Math.max(0, middle - baseF);

  /** A past season as "MM-DD" -> the middle of that day's high and low. */
  function unpacked(year, digits) {
    const days = new Map();
    for (let i = 0, day = `${year}-01-01`; i < digits.length; i += 2, day = plus(day, 1)) days.set(day.slice(5), parseInt(digits.slice(i, i + 2), 36) / 2);
    return { year: +year, days };
  }
  let hyannis = null;
  function seasonsNear(place) {
    if (!place) return null;
    const miles = 69 * Math.hypot(place.lat - AIRPORT.lat, (place.lon - AIRPORT.lon) * Math.cos(AIRPORT.lat * Math.PI / 180));
    if (!(miles <= NEAR)) return null;
    return hyannis || (hyannis = Object.entries(HYANNIS).map(([year, digits]) => unpacked(year, digits)));
  }

  /**
   * The high and low of each whole day. read: hours that were measured, ahead: hours that are forecast, both [{ ms, tempF }].
   * A forecast counts only for the hours after the last one measured. A day with hours missing is left out.
   */
  function daysOf(read, ahead, timeZone) {
    const words = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
    const good = list => (list || []).filter(x => x && Number.isFinite(x.ms) && between(x.tempF, -40, 120)), had = good(read), last = had.reduce((m, x) => Math.max(m, x.ms), -Infinity);
    const days = new Map();
    for (const x of [...had, ...good(ahead).filter(y => y.ms > last)]) {
      const p = Object.fromEntries(words.formatToParts(x.ms).map(q => [q.type, q.value])), date = `${p.year}-${p.month}-${p.day}`;
      const d = days.get(date) || days.set(date, { date, hiF: x.tempF, loF: x.tempF, hours: new Set() }).get(date);
      d.hiF = Math.max(d.hiF, x.tempF);
      d.loF = Math.min(d.loF, x.tempF);
      d.hours.add(p.hour);
    }
    return [...days.values()].filter(d => d.hours.size >= HOURS).sort((a, b) => (a.date < b.date ? -1 : 1)).map(({ date, hiF, loF }) => ({ date, hiF, loF }));
  }

  /** The middle of each day that is known. A record that can't be a day's high and low is no reading. */
  function known(days) {
    const out = new Map();
    for (const d of days || []) if (d && between(d.hiF, -40, 120) && between(d.loF, -40, 120) && d.hiF >= d.loF) out.set(d.date, (d.hiF + d.loF) / 2);
    return out;
  }

  function heat({ today, days }, baseF) {
    const have = known(days);
    let sum = 0, total = 0, missing = 0;
    for (let day = `${yearOf(today)}-01-01`; day < today; day = plus(day, 1)) {
      if (have.has(day)) sum += heatOf(have.get(day), baseF);
      else missing++;
      total++;
    }
    return { sum, read: total - missing, missing };
  }

  /** The day each sum is reached when `season` lends the days that are not known. '' for one it doesn't reach. */
  function reached(year, have, season, baseF, sums) {
    const out = sums.map(() => ''), end = `${year}-${LAST}`;
    let sum = 0, next = 0;
    for (let day = `${year}-01-01`; day < end && next < sums.length; day = plus(day, 1)) {
      let middle = have.get(day);
      if (middle === undefined && season) middle = season.days.get(day.slice(5)) ?? (day.endsWith('02-29') ? season.days.get('02-28') : undefined);
      if (middle === undefined) break;
      sum += heatOf(middle, baseF);
      while (next < sums.length && sum >= sums[next]) out[next++] = day;
    }
    return out;
  }

  /**
   * Every flight of the season `today` falls in, by date. from, likely and to are the earliest, the middle and the latest day, null where the days
   * known don't reach it and no past season is there to go on: without one, the count stops at the first day not known. by: 'read' (it is past, and
   * every day up to it was read), 'forecast' (some of those days are forecast) or 'usual' (past seasons lent some of them). missing: the days before
   * today that nobody read. first: the day the first flies of a flight a cover keeps out are likely.
   */
  function due({ today, days, past }) {
    const year = yearOf(today), have = known(days), seasons = (past || []).filter(s => s.year !== +year), lend = seasons.length ? seasons : [null], lines = [];
    const middle = dates => (dates[0] === '' ? null : dates[(dates.length - 1) >> 1]);   // of dates in order; a day that one of them doesn't reach comes first, as ''
    let sure = `${year}-01-01`;   // the first day of the year that is neither read nor forecast
    while (have.has(sure)) sure = plus(sure, 1);
    for (const insect of INSECTS) {
      const reach = sums => lend.map(season => reached(year, have, season, insect.baseF, sums)), ways = reach(insect.events.map(e => e.sum)), { missing } = heat({ today, days }, insect.baseF), { cover } = insect;
      insect.events.forEach((event, i) => {
        const dates = ways.map(w => w[i]).sort(), all = dates[0] !== '', to = all ? dates.at(-1) : null, likely = middle(dates);
        const line = { insect, event, from: all ? dates[0] : null, likely, to, by: !all ? null : to >= sure ? 'usual' : to < today ? 'read' : 'forecast', missing };
        if (cover && !i) line.first = cover.sum ? middle(reach([cover.sum]).flat().sort()) : likely && plus(likely, -cover.days);
        lines.push(line);
      });
    }
    return lines.sort((a, b) => (a.likely || '9').localeCompare(b.likely || '9'));
  }

  /**
   * The plantings a line of due() is about: of a crop the insect feeds on, in the ground on any day from `from` to `to`. Towers and trays are
   * left out. covered: it stands in a house or a tunnel on all those days, where the insect must first get in; so do crates not yet moved out.
   */
  function bedsAt(eng, { event, from, to }) {
    if (!from) return [];
    const first = E.s2d(from), last = E.s2d(to), out = [];
    for (const p of eng.plan.plantings) {
      const r = eng.calc(p), bed = eng.bedOf(p.bedId);
      if (!r || !bed || r.tw || r.rack || eng.neverInGround(p, r) || !event.on(r.c)) continue;
      if (eng.occupancyFrom(p, r) <= last && eng.standsThrough(p, r) >= first) out.push({ plantingId: p.id, bedId: bed.id, crop: r.c.name, covered: ['heated', 'tunnel'].includes(eng.envOf(bed)) || (!!r.out && r.out > last) });
    }
    return out;
  }

  const api = { INSECTS, SOURCES, daysOf, heat, due, bedsAt, seasonsNear };
  if (node) module.exports = api;
  else root.LRFInsectHeat = api;
})(typeof window !== 'undefined' ? window : globalThis);
