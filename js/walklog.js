/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm walk's records (#451): what was read at each stop, and the grower's own tasks. Rules only: it keeps and reads; no screen.
 *
 * Both are kept in the water and feed book (plan.lrfNext.waterFeed), which every version of the planner carries whole, so a page
 * still on an older version cannot drop them from a saved file.
 *   walks."<gardenId>|<day>"   one house on one day:
 *     plants    by planting and marked plant (1 to 3: the stem check reads three)  soil    by water zone, or by bed where no zone is set
 *               signs: the second signs seen on it, by the farm model's own ids (farmcore.SECOND_SIGNS)
 *     problems  by id (places [{ bedId, spot, from?, to? }] with derived beds, or older rows by beds/spots or problem and place; up to three photos)
 *               from and to are the stretch the grower marked, 0 at the bed's north end and 1 at its south. A stretch in two thirds is two
 *               places with the same pair; a place with no pair is the whole third
 *     answers   one row per prior find asked again: { walk, find, answer, at } (gone, better, same, worse)
 *     suggestions  Scout's guesses for an unnamed find, kept apart from the grower's own name: { find, state, askedAt, answeredAt, names, check, at }
 *     samples   tissue and disease lab samples tied to a find: { find, kind, takenOn, lab, sampleName, testId?, answer?, at }
 *     set       weekly fruit set answer, by crop: { crop, answer: 'setting' | 'dropping', at }
 *     lowered   the rows of tomatoes leaned and lowered that day, by "<bedId>|<row>", counted from 1 across the bed: { bedId, row, at }
 *     pages     pages passed on this walk, by page name: { at } (resume where the walk stopped; finish marks the walk done)
 *     picks     weekly move choices kept on the walk: way ({ id, crop, at }; id is farmcore's NO_MOVE for "Not this week") and worked ({ week, id, crop, answer, at })
 *     jobs      the one-tap answer, by job and crop
 *     leaks     one row per find, through repair; a clear check by zone      turgor  by crop, with the meter as it read then
 *     steps     the seconds each step took and how many were done in it: counts, never a running clock. A step that is there was done
 *   tasks."<id>"   the grower's own tasks: the words (body) and the tick, each with its own time, so a tick and a rewording both stand
 * Each reading is one record with the time it was taken (`at`). Two phones on one walk: js/merge.js takes each reading whole from
 * the later time. The lists of problems, jobs, answers and soil words are js/farmcore.js's own; what the walk led to that week is
 * kept by js/advicelog.js. A photo is named by its id alone; the picture is never in the plan.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const G = node ? require('./cropguide.js') : root.LRFCropGuide;
  const L = node ? require('./labtests.js') : root.LRFLabTests;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  if (!A || !F) throw Error('walklog needs js/advicelog.js and js/farmcore.js loaded first.');

  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const given = x => x !== undefined && x !== null && x !== '';
  const text = x => (given(x) ? String(x).trim() : '');
  const mapOf = x => (isObj(x) ? x : {});
  const SPOTS = ['door', 'middle', 'back'];
  const DOWN_THE_BED = [...SPOTS].reverse();   // a stretch is measured from the north end
  const INTO = 0.068;   // how far into a third a stretch goes before it counts: about two rows, as far as one touch lights
  const LEVELS = ['low', 'mid', 'top'];
  const MAX_PHOTOS = 3;
  const ANSWERS = ['gone', 'better', 'same', 'worse'];
  const GONE_TO_CLOSE = 1;
  const SUGGESTION_STATES = ['waiting', 'answered', 'failed'];
  const MAX_SUGGESTIONS = 3;
  const NAMED_BY = ['grower', 'scout', 'lab'];
  const SAMPLE_KINDS = ['tissue', 'disease'];
  const SET_ANSWERS = ['setting', 'dropping'];
  const DRAIN_BANDS = ['little', 'right', 'much'];
  const PAGE_NAMES = ['stem', 'leaks', 'mid', 'soil', 'new', 'lowered', 'done', 'worked', 'set', 'move', 'also', 'finish'];
  const PAGE_PREFIXES = ['look', 'signs', 'open'];
  const WORKED_ANSWERS = ['worked', 'partly', 'didnt'];
  const WEEK_RE = /^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/;
  const ELEMENT_ALIASES = {
    n: 'N', nitrogen: 'N', 'no3-n': 'N', 'nitrate-n': 'N', nitrate: 'N', 'nh4-n': 'N', 'ammonium-n': 'N',
    p: 'P', phosphorus: 'P',
    k: 'K', potassium: 'K',
    mg: 'Mg', magnesium: 'Mg',
    ca: 'Ca', calcium: 'Ca',
    fe: 'Fe', iron: 'Fe',
    mn: 'Mn', manganese: 'Mn',
    b: 'B', boron: 'B',
    s: 'S', sulfur: 'S', sulphur: 'S',
    zn: 'Zn', zinc: 'Zn',
    cu: 'Cu', copper: 'Cu',
    mo: 'Mo', molybdenum: 'Mo',
    na: 'Na', sodium: 'Na',
    cl: 'Cl', chloride: 'Cl', chlorine: 'Cl',
    al: 'Al', aluminum: 'Al', aluminium: 'Al',
    si: 'Si', silicon: 'Si'
  };
  // Fruit scars/splits (old fruit cannot heal), non-wilt physiological disorders, and drip observations are not asked again.
  const NOT_ASKED_AGAIN = [
    'edema', 'aerialRoots', 'bullish', 'leafRoll',
    'blossomEndRot', 'cracking', 'catface', 'blotchy',
    'sunscald', 'zipper', 'puffy', 'blossomDrop', 'crooked', 'fruitYellow',
    'other', 'drySpot', 'puddle'
  ];

  function need(raw, what) {
    const value = text(raw);
    if (!value) throw Error('Choose ' + what + '.');
    return value;
  }
  function decimal(raw) {
    if (typeof raw === 'number') {
      return raw;
    }
    if (typeof raw === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw.trim())) {
      return Number(raw);
    }
    return NaN;
  }
  function number(raw, what, lo, hi) {
    const n = Number(raw);
    if (!given(raw) || !Number.isFinite(n) || n < lo || n > hi) throw Error('Enter ' + what + ' from ' + lo + ' to ' + hi + '.');
    return n;
  }
  function word(raw, list, what) {
    if (!list.includes(raw)) throw Error('Choose ' + what + ': ' + list.join(', ') + '.');
    return raw;
  }

  // ── the walk ──
  function keyOf(gardenId, day) {
    const house = need(gardenId, 'the house');
    A.weekOf(day);   // refuses a day that does not read as one
    return house + '|' + day;
  }
  function parseWalkKey(walkKey) {
    if (typeof walkKey !== 'string') {
      throw Error('Choose the walk as house|YYYY-MM-DD.');
    }
    const idx = walkKey.lastIndexOf('|');
    if (idx <= 0 || idx === walkKey.length - 1) {
      throw Error('Choose the walk as house|YYYY-MM-DD.');
    }
    const gardenId = walkKey.slice(0, idx);
    const day = walkKey.slice(idx + 1);
    keyOf(gardenId, day);
    return { gardenId, day };
  }
  /** The book with one reading of one walk set; every other reading as it was. */
  function keep(book, gardenId, day, part, id, row, at) {
    const key = keyOf(gardenId, day);
    const walks = mapOf(book && book.walks);
    const walk = mapOf(walks[key]);
    const was = mapOf(walk[part]);
    const readings = { ...was, [id]: { ...row, at: A.stampAfter(was[id], at) } };
    return { ...(book || {}), walks: { ...walks, [key]: { ...walk, gardenId, date: day, [part]: readings } } };
  }
  const MEASURES = {
    headScale: raw => number(raw, 'the head against the pictures', -2, 2),
    headMm: raw => number(raw, 'the head in millimetres', 0, 40),
    newClusters: raw => number(raw, 'the new flower clusters', 0, 20),
    fruitSet: raw => word(raw, [true, false], 'whether fruit has set')
  };
  /** The second signs the farm model reads (farmcore.SECOND_SIGNS), each id once. */
  const SIGN_IDS = [...new Set(Object.values(F.SECOND_SIGNS || {}).flatMap(side => Object.values(side).flat().map(s => s.id)))];
  /** The signs seen, each once, in the order given; [] for none. An id the farm model does not know is refused, never dropped. */
  function signsOf(raw) {
    if (!given(raw)) return [];
    if (!Array.isArray(raw)) throw Error('Choose the signs seen from the list.');
    return [...new Set(raw.map(id => word(id, SIGN_IDS, 'a sign')))];
  }
  /** One marked plant. Only what was measured is kept on it, and the second signs seen on it. The row is replaced whole, so its slider and its signs are saved together. */
  function plant(book, gardenId, day, fields) {
    const row = { plantingId: need(fields.plantingId, 'the planting'), plant: word(Number(fields.plant || 1), [1, 2, 3], 'the marked plant') };
    if (given(fields.varietyId)) row.varietyId = String(fields.varietyId);
    const measured = Object.keys(MEASURES).filter(key => given(fields[key]));
    const signs = signsOf(fields.signs);
    if (!measured.length && !signs.length) throw Error('Enter what was measured on the plant.');
    for (const key of measured) row[key] = MEASURES[key](fields[key]);
    if (signs.length) row.signs = signs;
    return keep(book, gardenId, day, 'plants', row.plantingId + '|' + row.plant, row, fields.at);
  }
  /**
   * The squeeze test: by water zone, by bed where the zone is only proposed, or by bed and spot. By a meter, meter is its reading: { pctFull,
   * dryLine, others }, others the middle of the rest on its crop. Which side of them it stood on is kept, because the same dry soil proves a
   * low meter right and a high one wrong; an answer changed later, with no figures at hand, keeps the side it had.
   */
  function soil(book, gardenId, day, fields) {
    const proposed = String(fields.zoneId || '').startsWith('proposed:');
    const row = { feel: word(fields.feel, Object.keys(F.FEEL), 'how the soil feels') };
    if (given(fields.zoneId) && !proposed) row.zoneId = String(fields.zoneId);
    if (given(fields.bedId)) row.bedId = String(fields.bedId);
    if (given(fields.spot)) {
      row.spot = word(fields.spot, SPOTS, 'the spot in the bed');
      if (!text(row.bedId)) {
        throw Error('Choose the bed for that spot.');
      }
      row.bedId = text(row.bedId);
    }
    const id = row.spot ? 'bed:' + row.bedId + '|' + row.spot : (row.zoneId || 'bed:' + need(row.bedId, 'the water zone or the bed'));
    const { pctFull, others } = mapOf(fields.meter);
    const side = Number.isFinite(pctFull) && Number.isFinite(others) ? (pctFull > others ? 'above' : 'below') : mapOf(mapOf(book && book.walks)[keyOf(gardenId, day)]?.soil)[id]?.meter;
    if (row.spot && side) row.meter = side;
    const next = keep(book, gardenId, day, 'soil', id, row, fields.at);
    if (row.spot && (row.meter || fields.meter) && Q && typeof Q.stepOutFromSoil === 'function') {
      const since = given(fields.since) ? fields.since : day;
      const soilAt = next.walks[keyOf(gardenId, day)].soil[id].at;
      return Q.stepOutFromSoil(next, { gardenId, bedId: row.bedId, spot: row.spot, feel: row.feel, since, meter: row.meter ? { side: row.meter } : fields.meter }, { now: soilAt }).book;
    }
    return next;
  }
  /** A squeeze where a meter is asked about. A meter set aside by today's first answer is judged again when dry becomes damp, or damp dry. */
  function squeeze(book, gardenId, day, fields) {
    const was = mapOf(mapOf(mapOf(book && book.walks)[keyOf(gardenId, day)]).soil)['bed:' + fields.bedId + '|' + fields.spot];
    let next = book;
    if (was && (was.feel === 'dry') !== (fields.feel === 'dry')) {
      const set = Q.activePlacements(book).filter(p => p.gardenId === gardenId && p.bedId === fields.bedId && p.endAt == null && p.spot === fields.spot && p.steppedOut?.since === day);
      next = set.reduce((out, p) => Q.reseatProbe(out, p.id, { now: fields.at }).book, book);
    }
    return soil(next, gardenId, day, fields);
  }
  /** The leachate check for one bag crop on one walk: either ounces (in/out and optional EC) or a band by eye (little, right, much). */
  function drain(book, walkKey, crop, fields, more) {
    const fiveArg = isObj(more);
    const place = fiveArg ? { gardenId: need(walkKey, 'the house'), day: crop } : parseWalkKey(walkKey);
    if (fiveArg) {
      keyOf(place.gardenId, place.day);
    }
    const cropKey = need(fiveArg ? fields : crop, 'the crop');
    const data = fiveArg ? more : fields;
    if (!isObj(data)) {
      throw Error('Enter ounces in and ounces out, or choose how much drained.');
    }
    const hasBand = given(data.band);
    const hasOz = given(data.inOz) || given(data.outOz);
    if (hasBand && hasOz) {
      throw Error('Choose how much drained or enter ounces, not both.');
    }
    if (hasBand) {
      if (given(data.ec)) {
        throw Error('Enter ounces when recording drain EC.');
      }
      const band = word(data.band, DRAIN_BANDS, 'how much drained');
      return keep(book, place.gardenId, place.day, 'drain', cropKey, { band }, data.at);
    }
    const inOz = decimal(data.inOz);
    if (!Number.isFinite(inOz) || inOz <= 0) {
      throw Error('Enter ounces in above 0.');
    }
    const outOz = decimal(data.outOz);
    if (!Number.isFinite(outOz) || outOz < 0) {
      throw Error('Enter ounces out of 0 or more.');
    }
    if (outOz > inOz) {
      throw Error('Enter ounces out no higher than ounces in.');
    }
    const row = { inOz, outOz };
    if (given(data.ec)) {
      const ec = decimal(data.ec);
      if (!Number.isFinite(ec) || ec < 0 || ec > 20) {
        throw Error('Enter drain EC from 0 to 20 mS/cm.');
      }
      row.ec = ec;
    }
    return keep(book, place.gardenId, place.day, 'drain', cropKey, row, data.at);
  }
  function photosOf(raw) {
    if (!Array.isArray(raw)) throw Error('Choose up to ' + MAX_PHOTOS + ' photos as a list.');
    if (raw.length > MAX_PHOTOS) throw Error('Enter at most ' + MAX_PHOTOS + ' photos.');
    const out = [];
    for (const item of raw) {
      if (typeof item !== 'string' || !text(item)) throw Error('Choose each photo by its id.');
      const id = text(item);
      if (!out.includes(id)) out.push(id);
    }
    return out;
  }
  /** The thirds a stretch lies in, north first: each it goes well into, and always the one that holds most of it. */
  function spotsAlong(from, to) {
    const n = DOWN_THE_BED.length, lo = Math.min(from, to), hi = Math.max(from, to);
    const inside = DOWN_THE_BED.map((_, i) => Math.min(hi, (i + 1) / n) - Math.max(lo, i / n));
    const most = lo === hi ? Math.min(n - 1, Math.floor(lo * n)) : inside.indexOf(Math.max(...inside));
    return DOWN_THE_BED.filter((_, i) => i === most || inside[i] > INTO);
  }
  /** Places in one order: by bed as they come, then from the south end, a whole third before the stretches in it; none twice. */
  function sorted(places) {
    const beds = [...new Set(places.map(x => x.bedId))], seen = new Set();
    return places
      .filter(x => {
        const key = [x.bedId, x.spot, x.from, x.to].join('|');
        return !seen.has(key) && seen.add(key);
      })
      .sort((a, b) => beds.indexOf(a.bedId) - beds.indexOf(b.bedId) || SPOTS.indexOf(a.spot) - SPOTS.indexOf(b.spot) || (a.from ?? -1) - (b.from ?? -1) || (a.to ?? -1) - (b.to ?? -1));
  }
  /** What the grower marked, as places: { bedId, spot } for a whole third, or { bedId, from, to } for a stretch, whose thirds are worked out here. */
  function placesFrom(raw) {
    if (!Array.isArray(raw) || !raw.length) {
      throw Error('Choose at least one bed and spot for the problem.');
    }
    const places = sorted(raw.flatMap(item => {
      if (!isObj(item) || typeof item.bedId !== 'string' || !text(item.bedId)) {
        throw Error('Choose each bed from the house.');
      }
      const bedId = text(item.bedId);
      if (!given(item.from) && !given(item.to)) {
        return [{ bedId, spot: word(item.spot, SPOTS, 'where in the bed') }];
      }
      // A thousandth of the longest bed is an inch or two: closer than a finger marks.
      const [from, to] = [item.from, item.to].map(at => Math.round(number(at, 'how far along the bed', 0, 1) * 1000) / 1000).sort((a, b) => a - b);
      return spotsAlong(from, to).map(spot => ({ bedId, spot, from, to }));
    }));
    return { places, beds: [...new Set(places.map(x => x.bedId))] };
  }
  const along = at => typeof at === 'number' && at >= 0 && at <= 1;
  /** A row's own `places`, those that read. A pair that does not read leaves its third. */
  function savedPlaces(row) {
    return sorted((Array.isArray(row.places) ? row.places : [])
      .filter(x => isObj(x) && typeof x.bedId === 'string' && text(x.bedId) && SPOTS.includes(x.spot))
      .map(x => ({ bedId: text(x.bedId), spot: x.spot, ...(along(x.from) && along(x.to) && x.from <= x.to ? { from: x.from, to: x.to } : {}) })));
  }
  /** The one way to read where a find is: `places` when there; else an older row's `beds` by `spots`, or whole beds (`spot: null`). */
  function placesOf(row) {
    if (!isObj(row)) {
      return [];
    }
    if (Array.isArray(row.places) && row.places.length) {
      return sorted(savedPlaces(row).map(({ bedId, spot }) => ({ bedId, spot })));
    }
    const rawBeds = Array.isArray(row.beds) && row.beds.length
      ? row.beds
      : (typeof row.bedId === 'string' && text(row.bedId) ? [row.bedId] : []);
    const beds = [];
    for (const b of rawBeds) {
      if (typeof b === 'string' && text(b) && !beds.includes(text(b))) {
        beds.push(text(b));
      }
    }
    if (!beds.length) {
      return [];
    }
    const rawSpots = Array.isArray(row.spots) ? row.spots : [];
    const spots = SPOTS.filter(s => rawSpots.includes(s));
    const out = [];
    for (const bedId of beds) {
      if (spots.length) {
        for (const spot of spots) {
          out.push({ bedId, spot });
        }
      } else {
        out.push({ bedId, spot: null });
      }
    }
    return out;
  }
  /** Where a find is as the grower marked it: each stretch once ({ bedId, from, to }), and each third that has none ({ bedId, spot }). */
  function marksOf(row) {
    const saved = isObj(row) ? savedPlaces(row) : [];
    if (!saved.length) return placesOf(row);
    return sorted(saved.map(({ spot, ...x }) => (x.from === undefined ? { ...x, spot } : x)));
  }
  function problem(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose the problem.');
    }
    const walkKey = keyOf(gardenId, day);
    const row = { code: word(fields.code, [...Object.keys(F.PROBLEMS), 'drySpot', 'puddle'], 'the problem') };
    if (given(fields.id)) {
      row.id = need(fields.id, 'an id for the problem');
    }
    for (const key of ['plantingId', 'bedId', 'varietyId', 'note']) {
      if (text(fields[key])) {
        row[key] = text(fields[key]);
      }
    }
    if (given(fields.severity)) {
      row.severity = word(fields.severity, Object.keys(F.SEVERITY), 'how much of it');
    }
    const hasPlaces = fields.places !== undefined && fields.places !== null;
    const hasBeds = fields.beds !== undefined && fields.beds !== null;
    const hasSpots = fields.spots !== undefined && fields.spots !== null;
    if (hasPlaces && (hasBeds || hasSpots)) {
      throw Error('Choose places, or beds and spots, not both.');
    }
    const id = row.id || (row.code + '|' + (row.plantingId || row.bedId || 'house'));
    const was = mapOf(mapOf(mapOf(book && book.walks)[walkKey]).problems)[id];
    if (hasPlaces) {
      const pair = placesFrom(fields.places);
      row.places = pair.places;
      row.beds = pair.beds;
    } else {
      if (hasBeds) {
        if (!Array.isArray(fields.beds)) {
          throw Error('Choose the beds as a list.');
        }
        const beds = [];
        for (const b of fields.beds) {
          if (typeof b !== 'string' || !text(b)) {
            throw Error('Choose each bed from the house.');
          }
          const bed = text(b);
          if (!beds.includes(bed)) {
            beds.push(bed);
          }
        }
        if (beds.length) {
          row.beds = beds;
        }
      }
      if (hasSpots) {
        if (!Array.isArray(fields.spots)) {
          throw Error('Choose where in the bed: ' + SPOTS.join(', ') + '.');
        }
        const spots = [...new Set(fields.spots.map(s => word(s, SPOTS, 'where in the bed')))];
        if (spots.length) row.spots = spots;
      }
      if (!hasBeds && !hasSpots && !row.bedId && row.id && isObj(was)) {
        if (typeof was.bedId === 'string' && text(was.bedId)) {
          row.bedId = text(was.bedId);
        }
        if (Array.isArray(was.places) && was.places.length) {
          const kept = savedPlaces(was);
          if (kept.length) {
            row.places = kept;
            row.beds = [...new Set(kept.map(p => p.bedId))];
          }
        } else {
          if (Array.isArray(was.beds) && was.beds.length) {
            const beds = was.beds.filter(b => typeof b === 'string' && text(b)).map(text);
            if (beds.length) {
              row.beds = [...new Set(beds)];
            }
          }
          if (Array.isArray(was.spots) && was.spots.length) {
            const spots = was.spots.filter(s => SPOTS.includes(s));
            if (spots.length) {
              row.spots = [...new Set(spots)];
            }
          }
        }
      }
    }
    if (given(fields.level)) {
      row.level = word(fields.level, LEVELS, 'where on the plant');
    }
    const hasPhotos = fields.photos !== undefined;
    const hasPhoto = fields.photo !== undefined;
    if (hasPhotos && fields.photos !== null) {
      const list = photosOf(fields.photos);
      if (list.length) {
        row.photos = list;
        row.photo = list[0];
      }
    } else if (hasPhoto) {
      if (text(fields.photo)) {
        row.photo = text(fields.photo);
      }
    } else if (!hasPhotos && row.id && isObj(was)) {
      if (Array.isArray(was.photos) && was.photos.length) {
        const kept = was.photos.filter(p => typeof p === 'string' && text(p)).map(text);
        if (kept.length) {
          row.photos = kept;
          row.photo = kept[0];
        }
      } else if (text(was.photo)) {
        row.photo = text(was.photo);
      }
    }
    const stamp = A.stampAfter(was, fields.at);
    if (row.id && isObj(was)) {
      if (row.code === was.code) {
        if (NAMED_BY.includes(was.namedBy)) {
          row.namedBy = was.namedBy;
        }
        if (typeof was.namedAt === 'string' && Number.isFinite(Date.parse(was.namedAt))) {
          row.namedAt = was.namedAt;
        }
        if (was.keptUnknown === true && row.code === 'unknown') {
          row.keptUnknown = true;
        }
      } else {
        row.namedBy = 'grower';
        row.namedAt = A.stampAfter(was.namedAt ? { at: was.namedAt } : null, stamp);
      }
    }
    return keep(book, gardenId, day, 'problems', id, row, stamp);
  }
  function findOnWalk(book, walkKey, findId) {
    const probs = mapOf(mapOf(mapOf(book && book.walks)[walkKey]).problems);
    if (isObj(probs[findId])) {
      return { key: findId, row: probs[findId] };
    }
    for (const [key, row] of Object.entries(probs)) {
      if (isObj(row) && row.id === findId) {
        return { key, row };
      }
    }
    return null;
  }
  function locateFind(book, gardenId, day, findId, explicitWalk) {
    if (given(explicitWalk)) {
      const originWalk = need(explicitWalk, 'the walk where the problem was found');
      const origin = parseWalkKey(originWalk);
      if (origin.gardenId !== gardenId) {
        throw Error('Choose a problem from this house.');
      }
      if (day < origin.day) {
        throw Error('Enter a day on or after the problem was found.');
      }
      const hit = findOnWalk(book, originWalk, findId);
      if (!hit) {
        throw Error('Choose a problem that is still on that walk.');
      }
      return { walkKey: originWalk, gardenId: origin.gardenId, day: origin.day, hit };
    }
    const sameWalk = keyOf(gardenId, day);
    const sameHit = findOnWalk(book, sameWalk, findId);
    if (sameHit) {
      return { walkKey: sameWalk, gardenId, day, hit: sameHit };
    }
    const matches = [];
    for (const w of walks(book, gardenId)) {
      if (w.date > day) {
        continue;
      }
      const wk = w.gardenId + '|' + w.date;
      const hit = findOnWalk(book, wk, findId);
      if (hit) {
        matches.push({ walkKey: wk, gardenId: w.gardenId, day: w.date, hit });
      }
    }
    if (matches.length === 1) {
      return matches[0];
    }
    if (matches.length > 1) {
      throw Error('Choose which walk the problem belongs to.');
    }
    throw Error('Choose a problem on or before this day.');
  }
  function askedAgain(code) {
    return typeof code === 'string' && Boolean(F.PROBLEMS[code]) && !NOT_ASKED_AGAIN.includes(code);
  }
  /** Keep an answer (gone, better, same, worse) on today's walk for an earlier find, without editing the find itself. */
  function answer(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose an answer for the problem.');
    }
    keyOf(gardenId, day);
    const originWalk = need(fields.walk, 'the walk where the problem was found');
    const origin = parseWalkKey(originWalk);
    if (origin.gardenId !== gardenId) {
      throw Error('Choose a problem from this house.');
    }
    if (day < origin.day) {
      throw Error('Enter a day on or after the problem was found.');
    }
    const findId = need(fields.find, 'the problem');
    const hit = findOnWalk(book, originWalk, findId);
    if (!hit) {
      throw Error('Choose a problem that is still on that walk.');
    }
    const ans = word(fields.answer, ANSWERS, 'how the problem looks');
    const id = originWalk + '|' + hit.key;
    return keep(book, gardenId, day, 'answers', id, { walk: originWalk, find: hit.key, answer: ans }, fields.at);
  }
  /** Scout's suggested names for an unnamed problem, kept apart from the find so sync never overwrites a grower's name. */
  function suggest(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose the suggestion details.');
    }
    keyOf(gardenId, day);
    const findId = need(fields.find, 'the problem');
    const found = locateFind(book, gardenId, day, findId, fields.walk);
    const hit = found.hit;
    if (hit.row.code !== 'unknown') {
      throw Error('Choose an unnamed problem for Scout to look at.');
    }
    if (hit.row.keptUnknown === true) {
      throw Error('Choose an unnamed problem that has not been kept unknown.');
    }
    const state = word(fields.state, SUGGESTION_STATES, 'the suggestion state');
    const was = mapOf(mapOf(mapOf(book && book.walks)[found.walkKey]).suggestions)[hit.key];
    const stamp = A.stampAfter(was, fields.at);
    let askedAt = '';
    if (given(fields.askedAt)) {
      if (typeof fields.askedAt !== 'string' || !Number.isFinite(Date.parse(fields.askedAt))) {
        throw Error('Enter when Scout was asked.');
      }
      askedAt = fields.askedAt;
    } else if (isObj(was) && typeof was.askedAt === 'string' && Number.isFinite(Date.parse(was.askedAt))) {
      askedAt = was.askedAt;
    } else {
      askedAt = stamp;
    }
    let answeredAt = '';
    if (given(fields.answeredAt)) {
      if (typeof fields.answeredAt !== 'string' || !Number.isFinite(Date.parse(fields.answeredAt))) {
        throw Error('Enter when Scout answered.');
      }
      answeredAt = fields.answeredAt;
    } else if (state === 'answered') {
      answeredAt = stamp;
    }
    const names = [];
    if (fields.names !== undefined && fields.names !== null) {
      if (!Array.isArray(fields.names)) {
        throw Error('Choose up to ' + MAX_SUGGESTIONS + ' suggested names.');
      }
      if (fields.names.length > MAX_SUGGESTIONS) {
        throw Error('Enter at most ' + MAX_SUGGESTIONS + ' suggested names.');
      }
      const seen = new Set();
      for (const item of fields.names) {
        if (!isObj(item) || typeof item.code !== 'string' || !F.PROBLEMS[item.code] || item.code === 'unknown') {
          throw Error('Choose each suggested problem from the crop guide.');
        }
        if (item.likely !== undefined && item.likely !== null && typeof item.likely !== 'string') {
          throw Error('Enter how likely each guess is.');
        }
        if (item.why !== undefined && item.why !== null && typeof item.why !== 'string') {
          throw Error('Enter the reason for each guess.');
        }
        if (seen.has(item.code)) {
          continue;
        }
        seen.add(item.code);
        names.push({ code: item.code, likely: text(item.likely), why: text(item.why) });
      }
    }
    if (state === 'answered' && !names.length) {
      throw Error('Enter at least one suggested name.');
    }
    if (fields.check !== undefined && fields.check !== null && typeof fields.check !== 'string') {
      throw Error('Enter the check as text.');
    }
    const checkText = text(fields.check);
    if (isObj(was) && was.state === 'answered' && Array.isArray(was.names) && was.names.length && state !== 'answered') {
      return book;
    }
    const row = { find: hit.key, state, askedAt };
    if (answeredAt) {
      row.answeredAt = answeredAt;
    }
    if (names.length) {
      row.names = names;
    }
    if (checkText) {
      row.check = checkText;
    }
    return keep(book, found.gardenId, found.day, 'suggestions', hit.key, row, stamp);
  }
  function keepNamedProblem(book, gardenId, day, key, row) {
    const walkKey = keyOf(gardenId, day);
    const allWalks = mapOf(book && book.walks);
    const walk = mapOf(allWalks[walkKey]);
    const probs = mapOf(walk.problems);
    return { ...(book || {}), walks: { ...allWalks, [walkKey]: { ...walk, gardenId, date: day, problems: { ...probs, [key]: row } } } };
  }
  function elementOf(raw) {
    if (typeof raw !== 'string') {
      return '';
    }
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) {
      return '';
    }
    const stripPrefix = s => s.replace(/^(?:(?:leaf|tissue|sap|petiole|foliar|total|soluble|extractable|available)\s+)+/, '').trim();
    const stripUnit = s => s.replace(/(?:\s*%|[\s,:/-]+(?:pct|percent|ppm|ppb|mg\/kg|mg\/l|meq\/l|g\/kg|ug\/g))+$/i, '').trim();
    const direct = ELEMENT_ALIASES[stripUnit(stripPrefix(trimmed))];
    if (direct) {
      return direct;
    }
    const noParens = stripUnit(stripPrefix(trimmed.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim()));
    if (/\bratio\b|[:/]/.test(noParens)) {
      return '';
    }
    if (ELEMENT_ALIASES[noParens]) {
      return ELEMENT_ALIASES[noParens];
    }
    const parens = trimmed.match(/\(([^)]+)\)/g) || [];
    for (const p of parens) {
      const inner = p.slice(1, -1).trim();
      for (const piece of inner.split(/[,;\s]+/)) {
        const hit = ELEMENT_ALIASES[piece.trim()];
        if (hit) {
          return hit;
        }
      }
    }
    const head = stripUnit(stripPrefix(noParens.split(',')[0].trim()));
    if (ELEMENT_ALIASES[head]) {
      return ELEMENT_ALIASES[head];
    }
    return '';
  }
  function sampleKeyOf(findKey, kind) {
    return findKey + '|' + kind;
  }
  function findSample(book, walkKey, findKey, kind) {
    const samples = mapOf(mapOf(mapOf(book && book.walks)[walkKey]).samples);
    const keyed = sampleKeyOf(findKey, kind);
    if (isObj(samples[keyed]) && samples[keyed].kind === kind) {
      return samples[keyed];
    }
    if (isObj(samples[findKey]) && samples[findKey].kind === kind) {
      return samples[findKey];
    }
    return null;
  }
  function daysBetween(fromDay, toDay) {
    const a = Date.parse(fromDay + 'T00:00:00Z');
    const b = Date.parse(toDay + 'T00:00:00Z');
    return Math.round((b - a) / 86400000);
  }
  function validLabTest(book, gardenId, testId) {
    if (!L || !given(testId)) {
      return null;
    }
    const test = L.one(book, testId);
    if (!isObj(test) || (test.kind !== 'tissue' && test.kind !== 'sap') || test.gardenId !== gardenId) {
      return null;
    }
    return test;
  }
  /** Name an existing find on its walk or any day after it, or keep it unknown. Preserves id, places, beds, spots, photos, body edit time and walk day. */
  function name(book, gardenId, day, id, fields) {
    if (!isObj(fields)) {
      throw Error('Choose a name for the problem.');
    }
    keyOf(gardenId, day);
    const findId = need(id, 'the problem');
    const found = locateFind(book, gardenId, day, findId, fields.walk);
    const prev = found.hit.row;
    let namedAt;
    if (given(fields.namedAt)) {
      if (typeof fields.namedAt !== 'string' || !Number.isFinite(Date.parse(fields.namedAt))) {
        throw Error('Enter when the problem was named.');
      }
      namedAt = fields.namedAt;
    } else {
      namedAt = A.stampAfter(prev.namedAt ? { at: prev.namedAt } : null, fields.at);
    }
    const bodyAt = typeof prev.at === 'string' && Number.isFinite(Date.parse(prev.at)) ? prev.at : namedAt;
    const keepUnknown = fields.keptUnknown === true || fields.keepUnknown === true;
    const base = untimed(prev);
    if (keepUnknown) {
      if (given(fields.by) && fields.by !== 'grower') {
        throw Error('Choose grower when keeping a problem unknown.');
      }
      if (given(fields.code) && fields.code !== 'unknown') {
        throw Error('Choose a problem name or keep it unknown, not both.');
      }
      if (prev.code !== 'unknown') {
        throw Error('Choose an unnamed problem to keep unknown.');
      }
      const nextRow = { ...base, code: 'unknown', keptUnknown: true, namedBy: 'grower', namedAt, at: bodyAt };
      return keepNamedProblem(book, found.gardenId, found.day, found.hit.key, nextRow);
    }
    const validCodes = Object.keys(F.PROBLEMS).filter(c => c !== 'unknown');
    const code = word(fields.code, validCodes, 'the problem');
    const by = given(fields.by) ? word(fields.by, NAMED_BY, 'who named it') : 'grower';
    if (by === 'scout') {
      const sug = mapOf(mapOf(mapOf(book && book.walks)[found.walkKey]).suggestions)[found.hit.key];
      const allowed = isObj(sug) && sug.state === 'answered' && Array.isArray(sug.names) && sug.names.some(n => isObj(n) && n.code === code);
      if (!allowed) {
        throw Error('Choose a name from Scout’s list, or name it yourself.');
      }
    }
    if (by === 'lab') {
      const diseaseSmp = findSample(book, found.walkKey, found.hit.key, 'disease');
      const tissueSmp = findSample(book, found.walkKey, found.hit.key, 'tissue');
      if (!diseaseSmp && !tissueSmp) {
        throw Error('Choose a problem with a lab result before naming it from the lab.');
      }
      let labOk = false;
      let diseaseErr = '';
      if (diseaseSmp) {
        const ansCode = isObj(diseaseSmp.answer) ? diseaseSmp.answer.code : '';
        if (!ansCode || ansCode === 'none' || ansCode !== code) {
          diseaseErr = 'Choose the name the lab gave, or name it yourself.';
        } else if (given(diseaseSmp.answer.on) && day < diseaseSmp.answer.on) {
          diseaseErr = 'Enter a day on or after the lab answered.';
        } else {
          labOk = true;
        }
      }
      let tissueErr = '';
      if (!labOk && tissueSmp) {
        const test = validLabTest(book, found.gardenId, tissueSmp.testId);
        const targetEl = G && G.problems && G.problems[code] ? G.problems[code].element : '';
        if (!test) {
          tissueErr = 'Choose a problem with a linked tissue test before naming it from the lab.';
        } else if (given(test.date) && day < test.date) {
          tissueErr = 'Enter a day on or after the tissue test date.';
        } else if (!targetEl) {
          tissueErr = 'Choose a feeding deficiency from the crop guide for a tissue result.';
        } else {
          const readings = Array.isArray(test.readings) ? test.readings : [];
          const matches = readings.filter(r => elementOf(r && r.analyte) === targetEl);
          if (!readings.length) {
            tissueErr = 'Choose a tissue test with readings before naming it from the lab.';
          } else if (matches.length) {
            const hasLow = matches.some(r => L.readingWord(r) === 'low');
            const ruledOut = !hasLow && matches.some(r => {
              const w = L.readingWord(r);
              return w === 'in-range' || w === 'high';
            });
            if (ruledOut) {
              tissueErr = 'Choose an element the tissue test found low, or name it yourself.';
            } else {
              labOk = true;
            }
          } else if (readings.some(r => !elementOf(r && r.analyte))) {
            tissueErr = 'Choose recognized element names on the tissue test before naming from the lab, or name it yourself.';
          } else {
            labOk = true;
          }
        }
      }
      if (!labOk) {
        throw Error(diseaseErr && !tissueErr ? diseaseErr : tissueErr || diseaseErr || 'Choose a problem with a lab result before naming it from the lab.');
      }
    }
    const nextRow = { ...base, code, namedBy: by, namedAt, at: bodyAt };
    delete nextRow.keptUnknown;
    return keepNamedProblem(book, found.gardenId, found.day, found.hit.key, nextRow);
  }
  /** Record a tissue or disease lab sample tied to a find, or attach its linked testId / disease lab answer. Figures stay in labTests. */
  function sample(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose the sample details.');
    }
    keyOf(gardenId, day);
    const findId = need(fields.find, 'the problem');
    const found = locateFind(book, gardenId, day, findId, fields.walk);
    const samples = mapOf(mapOf(mapOf(book && book.walks)[found.walkKey]).samples);
    let kind;
    if (given(fields.kind)) {
      kind = word(fields.kind, SAMPLE_KINDS, 'the sample kind');
    } else {
      const existingKinds = SAMPLE_KINDS.filter(k => Boolean(findSample(book, found.walkKey, found.hit.key, k)));
      if (existingKinds.length === 1) {
        kind = existingKinds[0];
      } else {
        word('', SAMPLE_KINDS, 'the sample kind');
      }
    }
    const sampleKey = sampleKeyOf(found.hit.key, kind);
    const was = isObj(samples[sampleKey]) ? samples[sampleKey] : findSample(book, found.walkKey, found.hit.key, kind);
    let takenOn;
    if (given(fields.takenOn)) {
      if (typeof fields.takenOn !== 'string' || !A.dayOf(fields.takenOn)) {
        throw Error('Enter the day the sample was taken.');
      }
      if (fields.takenOn < found.day) {
        throw Error('Enter a sample day on or after the problem was found.');
      }
      takenOn = fields.takenOn;
    } else if (isObj(was) && typeof was.takenOn === 'string' && A.dayOf(was.takenOn)) {
      takenOn = was.takenOn;
    } else {
      takenOn = day;
    }
    if (fields.lab !== undefined && fields.lab !== null && typeof fields.lab !== 'string') {
      throw Error('Enter the lab name as text.');
    }
    if (fields.sampleName !== undefined && fields.sampleName !== null && typeof fields.sampleName !== 'string') {
      throw Error('Enter the sample name as text.');
    }
    const lab = fields.lab !== undefined ? text(fields.lab) : (isObj(was) ? text(was.lab) : '');
    const sampleName = fields.sampleName !== undefined ? text(fields.sampleName) : (isObj(was) ? text(was.sampleName) : '');
    const row = { find: found.hit.key, kind, takenOn, lab, sampleName };
    if (fields.testId !== undefined) {
      if (given(fields.testId)) {
        if (kind !== 'tissue') {
          throw Error('Choose a tissue sample to link a lab test.');
        }
        const tid = need(fields.testId, 'the lab test');
        if (!validLabTest(book, found.gardenId, tid)) {
          throw Error('Choose a tissue or sap test for this house.');
        }
        row.testId = tid;
      }
    } else if (kind === 'tissue' && isObj(was) && given(was.testId)) {
      row.testId = text(was.testId);
    }
    if (fields.answer !== undefined) {
      if (fields.answer !== null) {
        if (kind !== 'disease') {
          throw Error('Choose a disease sample for a lab answer.');
        }
        if (!isObj(fields.answer)) {
          throw Error('Choose what the lab found.');
        }
        const validAnsCodes = ['none', ...Object.keys(F.PROBLEMS).filter(c => c !== 'unknown')];
        const ansCode = word(fields.answer.code, validAnsCodes, 'the lab result');
        let ansOn = day;
        if (given(fields.answer.on)) {
          if (typeof fields.answer.on !== 'string' || !A.dayOf(fields.answer.on)) {
            throw Error('Enter when the lab answered.');
          }
          ansOn = fields.answer.on;
        }
        if (ansOn < takenOn) {
          throw Error('Enter a result day on or after the sample was taken.');
        }
        if (fields.answer.note !== undefined && fields.answer.note !== null && typeof fields.answer.note !== 'string') {
          throw Error('Enter the lab note as text.');
        }
        row.answer = { code: ansCode, on: ansOn, note: text(fields.answer.note) };
      }
    } else if (kind === 'disease' && isObj(was) && isObj(was.answer)) {
      row.answer = { ...was.answer };
    }
    const stamp = A.stampAfter(was, fields.at);
    return keep(book, found.gardenId, found.day, 'samples', sampleKey, row, stamp);
  }
  /** Link an existing tissue sample to a saved tissue/sap record in labTests without copying figures. */
  function linkSample(book, gardenId, day, findId, testId, fields = {}) {
    keyOf(gardenId, day);
    const id = need(findId, 'the problem');
    const tid = need(testId, 'the lab test');
    const found = locateFind(book, gardenId, day, id, isObj(fields) ? fields.walk : undefined);
    const was = findSample(book, found.walkKey, found.hit.key, 'tissue');
    if (!isObj(was)) {
      throw Error('Choose a tissue sample to link a lab test.');
    }
    return sample(book, gardenId, day, { find: found.hit.key, walk: found.walkKey, kind: 'tissue', testId: tid, at: isObj(fields) ? fields.at : undefined });
  }
  /** Record a disease lab's answer on an existing disease sample without renaming the find. */
  function sampleAnswer(book, gardenId, day, findId, fields) {
    if (!isObj(fields)) {
      throw Error('Choose what the lab found.');
    }
    keyOf(gardenId, day);
    const id = need(findId, 'the problem');
    const found = locateFind(book, gardenId, day, id, fields.walk);
    const was = findSample(book, found.walkKey, found.hit.key, 'disease');
    if (!isObj(was)) {
      throw Error('Choose a disease sample for a lab answer.');
    }
    return sample(book, gardenId, day, {
      find: found.hit.key,
      walk: found.walkKey,
      kind: 'disease',
      answer: { code: fields.code, on: fields.on, note: fields.note },
      at: fields.at
    });
  }
  // A clear check is not a dismissal. It must never replace a find, even on the same valve and day.
  function leak(book, gardenId, day, fields) {
    const zoneId = need(fields.zoneId, 'the water zone');
    const zone = book?.zones?.[zoneId];
    if (!zone || zone.gardenId !== gardenId) throw Error('Choose a zone in this garden.');
    const result = word(fields.result, ['none', 'found'], 'the leak check');
    if (result === 'none') return keep(book, gardenId, day, 'leaks', 'none|' + zoneId, { result, zoneId }, fields.at);
    const bedId = need(fields.bedId, 'the bed');
    if (!zone.beds?.includes(bedId)) throw Error('Choose a bed on this zone.');
    const spot = word(fields.spot, SPOTS, 'the spot in the bed');
    const kind = word(fields.kind, Object.keys(F.LEAK_KINDS), 'the kind of leak');
    const foundAt = A.stampAfter(null, fields.at);
    const photo = text(fields.photo);
    const job = F.farmerTask({ id: text(fields.id), text: F.LEAK_KINDS[kind].task, gardenId, bedId, photo, date: day });
    const id = job.id;
    if (book.tasks?.[id] || id.startsWith('none|') || walks(book).some(w => w.leaks?.[id])) throw Error('Choose a new id for the leak.');
    const row = { id, result, zoneId, bedId, spot, kind, foundAt };
    if (photo) row.photo = photo;
    const next = keep(book, gardenId, day, 'leaks', id, row, foundAt);
    return task(next, { ...job, date: day, at: foundAt });
  }
  /** One tap from either the leak card or its To do. Even a repair weeks later belongs to the original find. */
  function fixLeak(book, id, day, at) {
    const walk = walks(book).find(w => w.leaks?.[id]?.result === 'found');
    if (!walk || !given(day)) throw Error('Choose a leak and the day it was fixed.');
    if (walk.leaks[id].fixedAt || walk.leaks[id].fixedOn) return book;
    return tick(book, id, day, at);
  }
  /** Save the walk's meter bands, not the next day's readings. The answer still stands without a meter. */
  function turgor(book, gardenId, day, fields) {
    const crop = need(fields.crop, 'the crop');
    const answer = word(fields.answer, F.TURGOR, 'how the plants held up');
    const meters = (fields.meters || (fields.meter ? [fields.meter] : [])).map(m => {
      const zoneId = need(m.zoneId, 'the water zone');
      const bedId = need(m.bedId, 'the meter bed');
      const zone = book?.zones?.[zoneId];
      if (zone?.gardenId !== gardenId || !zone.beds?.includes(bedId)) throw Error('Choose a meter bed in this zone.');
      const band = word(m.band, F.WATER_BANDS, 'the meter band');
      const wetEvenings = number(m.wetEvenings ?? 0, 'wet evenings', 0, 3);
      return { zoneId, bedId, band, wetEvenings };
    });
    return keep(book, gardenId, day, 'turgor', crop, { crop, answer, hot: fields.hot === true, meters }, fields.at);
  }
  /** Weekly fruit set answer for one crop on a walk: setting or dropping. Never touches fruitSet on plant rows. */
  function setting(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose whether flowers are setting or dropping.');
    }
    const crop = need(fields.crop, 'the crop');
    const answer = word(fields.answer, SET_ANSWERS, 'whether flowers are setting');
    return keep(book, gardenId, day, 'set', crop, { crop, answer }, fields.at);
  }
  const rowKeyOf = (bedId, row) => need(bedId, 'the bed') + '|' + number(row, 'the row', 1, 99);
  /** The rows of tomatoes leaned and lowered on this day: `rows` are written down, `off` are taken off again. Each is { bedId, row }. */
  function lower(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose the rows that were lowered.');
    }
    const off = (fields.off || []).reduce((next, x) => remove(next, gardenId, day, 'lowered', rowKeyOf(x.bedId, x.row)), book);
    return (fields.rows || []).reduce((next, x) => keep(next, gardenId, day, 'lowered', rowKeyOf(x.bedId, x.row), { bedId: x.bedId, row: x.row }, fields.at), off);
  }
  /** The days each row was lowered up to `day`, by its key, the earliest first. */
  function loweredOn(book, gardenId, day) {
    const out = new Map();
    for (const walk of walks(book, gardenId)) {
      if (walk.date > day) continue;
      for (const [key, row] of Object.entries(mapOf(walk.lowered))) if (isObj(row)) out.set(key, [...(out.get(key) || []), walk.date]);
    }
    return out;
  }
  /** The grower's answer to one suggested job. */
  function job(book, gardenId, day, fields) {
    const row = { id: word(fields.id, Object.keys(F.CROP_WORK), 'the job'), crop: need(fields.crop, 'the crop'), reply: word(fields.reply, Object.keys(F.REPLIES), 'an answer') };
    if (text(fields.note)) row.note = text(fields.note);
    if (fields.repeated) row.repeated = true;
    return keep(book, gardenId, day, 'jobs', row.id + ':' + row.crop, row, fields.at);
  }
  /** A step done at this stop: how many were done in it (varieties read, jobs answered), and the seconds they took together where they were counted. */
  function step(book, gardenId, day, name, fields = {}) {
    const row = { seconds: given(fields.seconds) ? number(fields.seconds, 'the seconds', 0, 86400) : null, n: number(given(fields.n) ? fields.n : 1, 'how many', 1, 1000) };
    return keep(book, gardenId, day, 'steps', word(name, Object.keys(F.STEP_MIN), 'the step'), row, fields.at);
  }
  /** One reading taken out: a problem marked by mistake. */
  function remove(book, gardenId, day, part, id) {
    const key = keyOf(gardenId, day);
    const walks = mapOf(book && book.walks);
    const readings = mapOf(mapOf(walks[key])[part]);
    if (!readings[id]) return book;
    const left = { ...readings };
    delete left[id];
    const next = { ...book, walks: { ...walks, [key]: { ...walks[key], [part]: left } } };
    return part === 'leaks' && readings[id].result === 'found' ? removeTask(next, id) : next;
  }

  // ── the grower's tasks ──
  const BODY = ['text', 'note', 'gardenId', 'bedId', 'due', 'who', 'photo'];
  const AUTO = ['text', 'note', 'gardenId', 'bedId'];
  function isTickedRow(row) {
    return isObj(row) && isObj(row.tick) && typeof row.tick.on === 'string' && Boolean(A.dayOf(row.tick.on));
  }
  function walkJobWords(row) {
    const src = isObj(row && row.auto) ? row.auto : mapOf(row && row.body);
    return text(src.text);
  }
  function walkJobReworded(row) {
    if (!isObj(row) || !isObj(row.body)) {
      return false;
    }
    if (!isObj(row.auto)) {
      return true;
    }
    return text(row.body.text) !== text(row.auto.text) || text(row.body.note) !== text(row.auto.note);
  }
  function autoStamp(row) {
    return text(isObj(row && row.auto) ? row.auto.at : mapOf(row && row.body).at);
  }
  function compareStamp(a, b) {
    const ta = Date.parse(a);
    const tb = Date.parse(b);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
      return ta - tb;
    }
    return a < b ? -1 : a > b ? 1 : 0;
  }
  function walkJobAfter(a, b) {
    if (a.origin.day !== b.origin.day) {
      return a.origin.day > b.origin.day;
    }
    const cmp = compareStamp(a.stamp, b.stamp);
    if (cmp !== 0) {
      return cmp > 0;
    }
    return String(a.row.id) > String(b.row.id);
  }
  function walkJobOrigin(row) {
    if (!isObj(row) || !isObj(row.from) || typeof row.from.walk !== 'string' || typeof row.from.key !== 'string') {
      return null;
    }
    const idx = row.from.walk.lastIndexOf('|');
    if (idx <= 0) {
      return null;
    }
    const gardenId = row.from.walk.slice(0, idx);
    const day = row.from.walk.slice(idx + 1);
    const key = text(row.from.key);
    if (!gardenId || !A.dayOf(day) || !key) {
      return null;
    }
    return { gardenId, day, key, words: walkJobWords(row) };
  }
  /** Ids of open un-reworded walk rows superseded by a later walk row (open or ticked) with the same house and from.key but different generated words. */
  function outdatedWalkJobs(book) {
    const byHouseKey = new Map();
    for (const row of rows(book && book.tasks)) {
      if (!isObj(row.body) && !isObj(row.auto)) {
        continue;
      }
      const origin = walkJobOrigin(row);
      if (!origin) {
        continue;
      }
      const hk = origin.gardenId + '|' + origin.key;
      const list = byHouseKey.get(hk) || [];
      list.push({ row, origin, stamp: autoStamp(row) });
      byHouseKey.set(hk, list);
    }
    const outdated = new Set();
    for (const list of byHouseKey.values()) {
      if (list.length < 2) {
        continue;
      }
      for (const a of list) {
        if (isTickedRow(a.row) || walkJobReworded(a.row)) {
          continue;
        }
        for (const b of list) {
          if (b.row.id === a.row.id || b.origin.words === a.origin.words) {
            continue;
          }
          if (walkJobAfter(b, a)) {
            outdated.add(a.row.id);
            break;
          }
        }
      }
    }
    return outdated;
  }
  /** A new task, or new words on one already there. `id` comes from the planner's id maker. */
  function task(book, fields) {
    const id = need(fields.id, 'an id for the task');
    const tasks = mapOf(book && book.tasks);
    const was = isObj(tasks[id]) ? tasks[id] : null;
    const base = isObj(was && was.body) ? was.body : isObj(was && was.auto) ? was.auto : {};
    const said = { ...base, ...fields };
    const row = F.farmerTask({ ...said, date: was ? was.created : fields.date, id });
    if (given(said.note)) {
      if (typeof said.note !== 'string') {
        throw Error('Enter the task note as text.');
      }
      const cleanNote = text(said.note);
      if (cleanNote) {
        row.note = cleanNote;
      }
    }
    const body = Object.fromEntries(BODY.filter(key => given(row[key])).map(key => [key, row[key]]));
    body.at = A.stampAfter(was && was.body, fields.at);
    const next = { ...(was || {}), id, source: row.source, created: row.created, body };
    if (!was && fields.from !== undefined && fields.from !== null) {
      if (!isObj(fields.from)) {
        throw Error('Choose the walk and key for this job.');
      }
      const originWalk = need(fields.from.walk, 'the walk for this job');
      parseWalkKey(originWalk);
      const fromKey = need(fields.from.key, 'the key for this job');
      next.from = { walk: originWalk, key: fromKey };
    }
    return { ...(book || {}), tasks: { ...tasks, [id]: next } };
  }
  /** A walk job's generated words, written once in `auto` apart from the grower's own `body`. Never rewrites an existing row. */
  function walkTask(book, fields) {
    const id = need(fields.id, 'an id for the task');
    const tasks = mapOf(book && book.tasks);
    if (isObj(tasks[id])) {
      return book;
    }
    const row = F.farmerTask({ ...fields, date: fields.date, id });
    if (given(fields.note)) {
      if (typeof fields.note !== 'string') {
        throw Error('Enter the task note as text.');
      }
      const cleanNote = text(fields.note);
      if (cleanNote) {
        row.note = cleanNote;
      }
    }
    if (!isObj(fields.from)) {
      throw Error('Choose the walk and key for this job.');
    }
    const originWalk = need(fields.from.walk, 'the walk for this job');
    parseWalkKey(originWalk);
    const fromKey = need(fields.from.key, 'the key for this job');
    const auto = Object.fromEntries(AUTO.filter(key => given(row[key])).map(key => [key, row[key]]));
    auto.at = A.stampAfter(null, fields.at);
    const next = { id, source: row.source, created: row.created, from: { walk: originWalk, key: fromKey }, auto };
    return { ...(book || {}), tasks: { ...tasks, [id]: next } };
  }
  /** Refresh only auto.note and auto.bedId on today's unticked, unedited walk row (never changing auto.text or an earlier walk's row). */
  function refreshWalkTask(book, id, fields) {
    const tasks = mapOf(book && book.tasks);
    const was = isObj(tasks[id]) ? tasks[id] : null;
    if (!was || !isObj(was.from) || !isObj(was.auto) || isObj(was.body) || isTickedRow(was)) {
      return book;
    }
    if (!isObj(fields) || !given(fields.walk) || was.from.walk !== text(fields.walk)) {
      return book;
    }
    if (given(fields.note) && typeof fields.note !== 'string') {
      throw Error('Enter the task note as text.');
    }
    const cleanNote = text(fields.note);
    const cleanBed = text(fields.bedId) || null;
    const curNote = text(was.auto.note);
    const curBed = text(was.auto.bedId) || null;
    if (cleanNote === curNote && cleanBed === curBed) {
      return book;
    }
    const nextAuto = { ...was.auto, at: A.stampAfter(was.auto, fields.at) };
    if (cleanNote) {
      nextAuto.note = cleanNote;
    } else {
      delete nextAuto.note;
    }
    if (cleanBed) {
      nextAuto.bedId = cleanBed;
    } else {
      delete nextAuto.bedId;
    }
    return { ...(book || {}), tasks: { ...tasks, [id]: { ...was, auto: nextAuto } } };
  }
  const RESEAT_JOB = 'Reseat the soil meter';
  /**
   * The meter of a RESEAT_JOB, wherever it is ticked; the job to check the drip there has the same key and leaves the meter as it is. The tick
   * taken off goes by the job's own squeeze, and only while that is the last one at its spot. A row with no side is from a meter that read below
   * the others.
   */
  function reseated(book, task, done, now) {
    const { key, gardenId, day, words } = mapOf(walkJobOrigin(task));
    if (words !== RESEAT_JOB || !key.startsWith('soil:')) return book;
    const [bedId, spot] = key.slice('soil:'.length).split('|'), id = 'bed:' + bedId + '|' + spot;
    const last = walks(book, gardenId).filter(w => isObj(mapOf(w.soil)[id])).at(-1);
    const squeeze = last?.date === day ? { feel: last.soil[id].feel, side: last.soil[id].meter || 'below', since: day } : null;
    return Q.reseatFromJob(book, { gardenId, bedId, spot }, done, squeeze, { now });
  }
  /** Ticked on a day, or with no day unticked: said outright, so that the later tap stands on every device. */
  function tick(book, id, day, at) {
    const tasks = mapOf(book && book.tasks);
    if (given(day)) A.weekOf(day);
    const walk = walks(book).find(w => w.leaks?.[id]?.result === 'found');
    const found = walk?.leaks[id];
    // A deleted To do does not erase the find or prevent a repair from its card.
    if (!isObj(tasks[id]) && !found) throw Error('That task is no longer there.');
    if (found && given(day) && day < walk.date) throw Error('Enter the day the leak was fixed.');
    const row = { on: given(day) ? day : null, at: A.stampAfter(tasks[id]?.tick || found, at) };
    let nextTasks = tasks;
    if (tasks[id]) {
      nextTasks = { ...tasks, [id]: { ...tasks[id], tick: row } };
      const origin = walkJobOrigin(tasks[id]);
      if (origin) {
        const outdated = outdatedWalkJobs(book);
        const prevOn = mapOf(tasks[id].tick).on;
        const wasTicked = typeof prevOn === 'string' && Boolean(A.dayOf(prevOn));
        for (const [otherId, other] of Object.entries(tasks)) {
          if (otherId === id || !isObj(other)) {
            continue;
          }
          const o = walkJobOrigin(other);
          if (!o || o.gardenId !== origin.gardenId || o.key !== origin.key || o.words !== origin.words) {
            continue;
          }
          const otherOn = mapOf(other.tick).on;
          const otherTicked = typeof otherOn === 'string' && Boolean(A.dayOf(otherOn));
          if (row.on && !wasTicked && !otherTicked && !outdated.has(otherId) && o.day <= row.on) {
            nextTasks[otherId] = { ...other, tick: { on: row.on, with: id, at: A.stampAfter(other.tick, row.at) } };
          } else if (!row.on && wasTicked && otherTicked && mapOf(other.tick).with === id) {
            nextTasks[otherId] = { ...other, tick: { on: null, at: A.stampAfter(other.tick, row.at) } };
          }
        }
      }
    }
    const next = tasks[id] ? { ...book, tasks: nextTasks } : book;
    if (!found) return reseated(next, tasks[id], Boolean(row.on), row.at);
    const repair = { ...found };
    if (row.on) {
      repair.fixedAt = row.at;
      repair.fixedOn = row.on;
    } else {
      delete repair.fixedAt;
      delete repair.fixedOn;
    }
    return keep(next, walk.gardenId, walk.date, 'leaks', id, repair, row.at);
  }
  function removeTask(book, id) {
    const left = { ...mapOf(book && book.tasks) };
    delete left[id];
    return { ...(book || {}), tasks: left };
  }

  // ── read back, in the shapes js/farmcore.js reads ──
  const untimed = row => {
    const { at, ...rest } = row;
    return rest;
  };
  const rows = map => Object.values(mapOf(map)).filter(isObj);
  /** The walks kept, oldest first; of one house where it is named. One whose date is no real day is passed over: it belongs to no week. */
  function walks(book, gardenId) {
    return rows(book && book.walks)
      .filter(w => typeof w.date === 'string' && A.dayOf(w.date) && (!gardenId || w.gardenId === gardenId))
      .sort((a, b) => a.date.localeCompare(b.date) || String(a.gardenId).localeCompare(String(b.gardenId)));
  }
  /** One walk's leachate checks, by crop: ounce rows with band from LEACH_SHARE, or band-only rows with null figures. Accepts a walk or (book, walkKey). */
  function drainOf(walkOrBook, walkKey) {
    const walk = typeof walkKey === 'string' ? mapOf(mapOf(walkOrBook && walkOrBook.walks)[walkKey]) : mapOf(walkOrBook);
    const [lo, hi] = Array.isArray(F.LEACH_SHARE) && F.LEACH_SHARE.length === 2 ? F.LEACH_SHARE : [10, 20];
    const out = {};
    for (const [crop, row] of Object.entries(mapOf(walk.drain))) {
      if (!isObj(row)) {
        continue;
      }
      if (DRAIN_BANDS.includes(row.band) && !given(row.inOz) && !given(row.outOz)) {   // null too: the week reads a walk already read once (js/farmweek.js readable)
        out[crop] = { band: row.band, pct: null, inOz: null, outOz: null, ec: null };
        continue;
      }
      if (typeof row.inOz !== 'number' || !Number.isFinite(row.inOz) || row.inOz <= 0) {
        continue;
      }
      if (typeof row.outOz !== 'number' || !Number.isFinite(row.outOz) || row.outOz < 0 || row.outOz > row.inOz) {
        continue;
      }
      const entry = {
        pct: Math.round((row.outOz / row.inOz) * 100),
        inOz: row.inOz,
        outOz: row.outOz,
        ec: typeof row.ec === 'number' && Number.isFinite(row.ec) ? row.ec : null
      };
      entry.band = entry.pct < lo ? 'little' : entry.pct > hi ? 'much' : 'right';
      out[crop] = entry;
    }
    return out;
  }
  /** One walk as weekPlan's `checkin`. A squeeze keeps its time: water run after it comes on top of what the hand felt. */
  function checkinOf(walk) {
    const turgor = rows(walk.turgor).filter(r => F.TURGOR.includes(r.answer)).map(r => ({ ...untimed(r), date: r.date || walk.date }));
    const out = { id: walk.gardenId + '|' + walk.date, date: walk.date, gardenId: walk.gardenId, entries: rows(walk.plants).map(untimed), soil: rows(walk.soil),
      problems: rows(walk.problems).map(untimed), drain: drainOf(walk), leaks: rows(walk.leaks).map(untimed), turgor };
    if (rows(walk.set).some(r => r.answer === 'dropping')) {
      out.blossomDrop = true;
    }
    return out;
  }
  /** One task as farmerTask made it: `done` is the day it was ticked, or null. Grower `body` stands over generated `auto`. */
  function taskOf(row) {
    const src = isObj(row.body) ? row.body : mapOf(row.auto);
    const { at, ...body } = src;
    const out = { id: row.id, source: row.source, gardenId: null, bedId: null, due: null, who: 'me', photo: null, ...body, created: row.created, done: mapOf(row.tick).on || null };
    if (isObj(row.from) && given(row.from.walk) && given(row.from.key)) {
      out.from = { walk: text(row.from.walk), key: text(row.from.key) };
    }
    return out;
  }
  /** All tasks, omitting outdated open walk rows, folding open duplicate walk copies (same house, from.key and generated words) to the oldest, and hiding sibling ticks closed with another ticked copy. */
  function tasks(book) {
    const map = mapOf(book && book.tasks);
    const list = rows(map).filter(row => isObj(row.body) || isObj(row.auto));
    const outdated = outdatedWalkJobs(book);
    const openKept = new Map();
    const out = [];
    for (const row of list) {
      const origin = walkJobOrigin(row);
      if (!origin) {
        out.push(taskOf(row));
        continue;
      }
      const on = mapOf(row.tick).on;
      const doneOn = typeof on === 'string' && A.dayOf(on) ? on : '';
      if (doneOn) {
        const leaderId = text(mapOf(row.tick).with);
        const leader = leaderId ? map[leaderId] : null;
        const leaderOn = isObj(leader) ? mapOf(leader.tick).on : '';
        if (leaderId && typeof leaderOn === 'string' && A.dayOf(leaderOn)) {
          continue;
        }
        out.push(taskOf(row));
        continue;
      }
      if (outdated.has(row.id)) {
        continue;
      }
      const groupKey = origin.gardenId + '|' + origin.key + '|' + origin.words;
      const prev = openKept.get(groupKey);
      if (!prev || origin.day < prev.origin.day || (origin.day === prev.origin.day && String(row.id).localeCompare(String(prev.row.id)) < 0)) {
        openKept.set(groupKey, { origin, row });
      }
    }
    for (const entry of openKept.values()) {
      out.push(taskOf(entry.row));
    }
    return out;
  }
  /** Every counted step as walkBudget's history: the seconds one took. */
  function stepHistory(book) {
    const out = [];
    for (const walk of walks(book)) {
      for (const [name, row] of Object.entries(mapOf(walk.steps))) {
        if (isObj(row) && Number.isFinite(row.seconds) && row.n > 0) out.push({ gardenId: walk.gardenId, date: walk.date, step: name, seconds: row.seconds / row.n });
      }
    }
    return out;
  }
  /** The photos a walk or a task names, a walk whose date does not read included: a plan opened over this one must not take them out (js/appsave.js). */
  function photoIds(book) {
    const named = rows(book && book.walks).flatMap(w => rows(w.problems).concat(rows(w.leaks))).concat(rows(book && book.tasks).map(row => mapOf(row.body)));
    const out = new Set();
    for (const row of named) {
      if (Array.isArray(row.photos) && row.photos.length) {
        for (const id of row.photos) if (text(id)) out.add(text(id));
      }
      if (text(row.photo)) out.add(text(row.photo));
    }
    return out;
  }

  /** Finds still open before `day` in one house, oldest first, each with its places and last answer/day. Worked out every time, never stored. */
  function openFinds(book, gardenId, day) {
    keyOf(gardenId, day);
    const prior = walks(book, gardenId).filter(w => w.date < day);
    const out = [];
    for (const w of prior) {
      const originWalk = w.gardenId + '|' + w.date;
      const entries = Object.entries(mapOf(w.problems))
        .filter(([, r]) => isObj(r))
        .sort(([ka, a], [kb, b]) => {
          const ta = typeof a.at === 'string' ? Date.parse(a.at) : NaN;
          const tb = typeof b.at === 'string' ? Date.parse(b.at) : NaN;
          if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) {
            return ta - tb;
          }
          return ka.localeCompare(kb);
        });
      for (const [findKey, findRow] of entries) {
        if (!askedAgain(findRow.code)) {
          continue;
        }
        let consecutiveGone = 0;
        let lastAnswer = null;
        let lastDay = null;
        for (const aw of prior) {
          if (aw.date < w.date) {
            continue;
          }
          for (const ansRow of rows(aw.answers)) {
            if (ansRow.walk !== originWalk) {
              continue;
            }
            if (ansRow.find !== findKey && !(findRow.id && ansRow.find === findRow.id)) {
              continue;
            }
            if (!ANSWERS.includes(ansRow.answer)) {
              continue;
            }
            lastAnswer = ansRow.answer;
            lastDay = aw.date;
            if (ansRow.answer === 'gone') {
              consecutiveGone += 1;
            } else {
              consecutiveGone = 0;
            }
          }
        }
        if (consecutiveGone >= GONE_TO_CLOSE) {
          continue;
        }
        out.push({
          walk: originWalk,
          find: findKey,
          date: w.date,
          code: findRow.code,
          places: placesOf(findRow),
          severity: findRow.severity || null,
          row: untimed(findRow),
          lastAnswer,
          lastDay
        });
      }
    }
    return out;
  }
  /** Samples still waiting for a result as of `day`, oldest first, with days since taken. Reopens if a linked lab test is removed. */
  function openSamples(book, day, gardenId) {
    if (!given(day) || !A.dayOf(day)) {
      throw Error('Enter the day.');
    }
    const out = [];
    for (const w of walks(book, gardenId)) {
      if (w.date > day) {
        continue;
      }
      const walkKey = w.gardenId + '|' + w.date;
      for (const [sampleKey, row] of Object.entries(mapOf(w.samples))) {
        if (!isObj(row) || !SAMPLE_KINDS.includes(row.kind)) {
          continue;
        }
        const takenOn = typeof row.takenOn === 'string' && A.dayOf(row.takenOn) ? row.takenOn : w.date;
        if (takenOn > day) {
          continue;
        }
        const hit = findOnWalk(book, walkKey, row.find || sampleKey);
        if (!hit) {
          continue;
        }
        if (row.kind === 'tissue') {
          const test = validLabTest(book, w.gardenId, row.testId);
          if (test && (!given(test.date) || test.date <= day)) {
            continue;
          }
        } else if (row.kind === 'disease') {
          const ans = isObj(row.answer) ? row.answer : null;
          const validAns = Boolean(ans && typeof ans.code === 'string' && (ans.code === 'none' || (F.PROBLEMS[ans.code] && ans.code !== 'unknown')));
          const ansReady = !ans || !given(ans.on) || (A.dayOf(ans.on) && ans.on <= day);
          if (validAns && ansReady) {
            continue;
          }
        }
        out.push({
          walk: walkKey,
          gardenId: w.gardenId,
          date: w.date,
          find: hit.key,
          code: hit.row.code,
          places: placesOf(hit.row),
          kind: row.kind,
          takenOn,
          days: daysBetween(takenOn, day),
          lab: text(row.lab),
          sampleName: text(row.sampleName),
          row: untimed(row)
        });
      }
    }
    out.sort((a, b) => a.takenOn.localeCompare(b.takenOn) || a.walk.localeCompare(b.walk) || a.find.localeCompare(b.find) || a.kind.localeCompare(b.kind));
    return out;
  }

  /** Whether a walk page name matches the drawing's fixed names or prefixed names (look:, signs:, open:). */
  function isPageName(raw) {
    if (typeof raw !== 'string' || !raw || raw !== raw.trim()) {
      return false;
    }
    if (PAGE_NAMES.includes(raw)) {
      return true;
    }
    const idx = raw.indexOf(':');
    if (idx <= 0) {
      return false;
    }
    const prefix = raw.slice(0, idx);
    const rest = raw.slice(idx + 1);
    return PAGE_PREFIXES.includes(prefix) && rest.length > 0 && rest === rest.trim();
  }
  /** Record that the walk went on from one page on this farm day. Unknown page names are refused. */
  function page(book, gardenId, day, name, at) {
    if (!isPageName(name)) {
      throw Error('Choose a valid walk page.');
    }
    const stamp = isObj(at) ? at.at : at;
    return keep(book, gardenId, day, 'pages', name, {}, stamp);
  }
  /** Take finish off this walk when "Change an answer" is pressed; every other passed page and answer stays. */
  function reopen(book, gardenId, day) {
    return remove(book, gardenId, day, 'pages', 'finish');
  }
  /** The way chosen this week on this walk: record only. */
  function pickWay(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose the way for this week.');
    }
    const id = need(fields.id, 'the way');
    const crop = need(fields.crop, 'the crop');
    return keep(book, gardenId, day, 'picks', 'way', { id, crop }, fields.at);
  }
  /** Whether last week's move worked, kept on this walk: record only. */
  function pickWorked(book, gardenId, day, fields) {
    if (!isObj(fields)) {
      throw Error('Choose whether last week’s move worked.');
    }
    const thisWeek = A.weekOf(day);
    const week = need(fields.week, 'last week');
    if (!WEEK_RE.test(week)) {
      throw Error('Enter last week as year-Wweek.');
    }
    if (week >= thisWeek) {
      throw Error('Choose an earlier week for last week’s move.');
    }
    const id = need(fields.id, 'last week’s move');
    const crop = need(fields.crop, 'the crop');
    const answer = word(fields.answer, WORKED_ANSWERS, 'whether last week’s move worked');
    return keep(book, gardenId, day, 'picks', 'worked', { week, id, crop, answer }, fields.at);
  }
  /** The walk page names passed on this house and farm day alone (never carried over from an earlier day). */
  function passed(book, gardenId, day) {
    const key = keyOf(gardenId, day);
    const walk = mapOf(mapOf(book && book.walks)[key]);
    return Object.entries(mapOf(walk.pages))
      .filter(([name, row]) => isPageName(name) && isObj(row))
      .map(([name]) => name);
  }
  /** The first page of today's walk order not yet passed, or null when finish is there (or every page is passed). */
  function resumeAt(names, pages) {
    const seen = new Set(names instanceof Set ? names : Array.isArray(names) ? names : []);
    if (seen.has('finish')) {
      return null;
    }
    const list = Array.isArray(pages) ? pages : [];
    for (const name of list) {
      if (!seen.has(name)) {
        return name;
      }
    }
    return null;
  }
  /** Read this walk's kept picks ({ way, worked }, each null when absent). Accepts (book, gardenId, day) or (walk). */
  function picksOf(walkOrBook, gardenId, day) {
    const walk = gardenId !== undefined
      ? mapOf(mapOf(walkOrBook && walkOrBook.walks)[keyOf(gardenId, day)])
      : mapOf(walkOrBook);
    const raw = mapOf(walk.picks);
    const way = isObj(raw.way) && text(raw.way.id) && text(raw.way.crop)
      ? { id: text(raw.way.id), crop: text(raw.way.crop) }
      : null;
    const worked = isObj(raw.worked) && WEEK_RE.test(String(raw.worked.week || '')) && text(raw.worked.id) && text(raw.worked.crop) && WORKED_ANSWERS.includes(raw.worked.answer)
      ? { week: raw.worked.week, id: text(raw.worked.id), crop: text(raw.worked.crop), answer: raw.worked.answer }
      : null;
    return { way, worked };
  }

  /**
   * The moves some weeks' records keep (advicelog.movesOf) that the house was given. A week approved before the grower said "Not this week"
   * still holds its move, but only Water carried it out, by the minutes approved: any other lever left the house as it was.
   */
  function movesGiven(book, gardenId, records) {
    return A.movesOf(records).filter(move => {
      const last = walks(book, gardenId).filter(w => A.weekOf(w.date) === move.week).map(w => picksOf(w).way).findLast(Boolean);
      return move.lever === 'water' || !last || last.id !== F.NO_MOVE;
    });
  }

  const api = { SPOTS, LEVELS, SIGN_IDS, ANSWERS, GONE_TO_CLOSE, NOT_ASKED_AGAIN, SUGGESTION_STATES, MAX_SUGGESTIONS, NAMED_BY, SAMPLE_KINDS, SET_ANSWERS, DRAIN_BANDS, PAGE_NAMES, PAGE_PREFIXES, WORKED_ANSWERS, keyOf, sampleKeyOf, plant, soil, squeeze, drain, problem, placesOf, marksOf, spotsAlong, answer, suggest, name, sample, linkSample, sampleAnswer, openFinds, openSamples, leak, fixLeak, turgor, setting, rowKeyOf, lower, loweredOn, job, step, isPageName, page, reopen, pickWay, pickWorked, passed, resumeAt, picksOf, movesGiven, remove, task, walkTask, refreshWalkTask, walkJobReworded, outdatedWalkJobs, tick, removeTask, walks, drainOf, checkinOf, taskOf, tasks, RESEAT_JOB, stepHistory, photoIds };
  if (node) module.exports = api;
  root.LRFWalkLog = api;
})(typeof self !== 'undefined' ? self : globalThis);
