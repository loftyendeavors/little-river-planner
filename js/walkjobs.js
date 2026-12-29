/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Walk jobs (#1174): every job from a farm walk is one row in waterFeed.tasks, never a second store.
 *
 * Rules only: no screen code here.
 *   id     walk|<gardenId>|<day>|<key>|<slug>   written once; two phones finishing one walk with the same words write one job
 *   from   { walk, key }                        set once when kept; tick and rewording merge as usual
 *   keys   move:<way id>:<crop>, work:<job id>:<crop>, sign:shoot, find:<find id>, sample:<find id>,
 *          soil:<bedId>|<spot>, roots:<crop>, set:<crop>, drain:<crop>, name:<find id>
 * Leaks keep the To do js/walklog.js leak() already makes. Leaning and lowering keeps no task either: which rows are left is read off the rows
 * written down (lowering).
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./advicelog.js') : root.LRFAdviceLog;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./farmcore.js') : root.LRFCore;
  const G = node ? require('./cropguide.js') : root.LRFCropGuide;
  const K = node ? require('./walklog.js') : root.LRFWalkLog;
  if (!A || !F || !K) {
    throw Error('walkjobs needs js/advicelog.js, js/farmcore.js and js/walklog.js loaded first.');
  }

  const isObj = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
  const given = x => x !== undefined && x !== null && x !== '';
  const text = x => (given(x) ? String(x).trim() : '');
  const mapOf = x => (isObj(x) ? x : {});
  const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');

  // The same words the walk's pages use: the door is taken to be the south end.
  const SPOT_WORD = Object.freeze({
    door: 'south',
    middle: 'middle',
    back: 'north'
  });

  // Action words for walk finds (docs/design/water-and-steering/walk-round-7/app.js ACT).
  const ACT = Object.freeze({
    thrips: 'Treat the thrips',
    aphids: 'Treat the aphids',
    mites: 'Treat the spider mites',
    broadMites: 'Treat the broad mites',
    russetMites: 'Treat the russet mites',
    whitefly: 'Treat the whitefly',
    caterpillars: 'Pick off the caterpillars',
    leafMold: 'Take off the moldy leaves',
    powderyMildew: 'Take off the leaves with powdery mildew',
    downyMildew: 'Take off the leaves with downy mildew',
    septoria: 'Take off the leaves with septoria',
    bacterial: 'Take off the spotted leaves, dry',
    bactSpeck: 'Take off the spotted leaves, dry',
    bactSpot: 'Take off the spotted leaves, dry',
    earlyBlight: 'Take off the leaves with target spots',
    grayMold: 'Cut out the gray mold',
    grayMoldFruit: 'Pick off the fruit with gray mold',
    blossomEndRot: 'Pick off the fruit with end rot',
    cracking: 'Pick the split fruit',
    wilt: 'Check the stem base and the roots'
  });

  const HAND_MOVE_IDS = new Set(['more', 'fewer', 'leaf', 'small']);

  function parseWalk(walkKey) {
    if (typeof walkKey !== 'string') {
      return null;
    }
    const idx = walkKey.lastIndexOf('|');
    if (idx <= 0) {
      return null;
    }
    const gardenId = walkKey.slice(0, idx);
    const day = walkKey.slice(idx + 1);
    if (!gardenId || !A.dayOf(day)) {
      return null;
    }
    return { gardenId, day };
  }

  function bedLabel(bedId, beds) {
    if (Array.isArray(beds)) {
      const hit = beds.find(b => isObj(b) && b.id === bedId);
      if (hit && given(hit.bed)) {
        return 'bed ' + text(hit.bed);
      }
    } else if (isObj(beds) && given(beds[bedId])) {
      return 'bed ' + text(beds[bedId]);
    }
    return bedId;
  }

  function formatPlaces(places, beds) {
    if (!Array.isArray(places) || !places.length) {
      return '';
    }
    const byBed = new Map();
    for (const p of places) {
      if (!isObj(p) || !given(p.bedId)) {
        continue;
      }
      const list = byBed.get(p.bedId) || [];
      if (p.spot && !list.includes(p.spot)) {
        list.push(p.spot);
      }
      byBed.set(p.bedId, list);
    }
    const parts = [];
    for (const [bid, spots] of byBed.entries()) {
      const name = bedLabel(bid, beds);
      if (spots.length === 3) {
        parts.push(name + ', all along');
      } else if (spots.length) {
        parts.push(name + ', ' + spots.map(s => SPOT_WORD[s] || s).join(' and '));
      } else {
        parts.push(name);
      }
    }
    return cap(parts.join('; '));
  }

  function singleBed(places) {
    if (!Array.isArray(places) || !places.length) {
      return null;
    }
    const ids = [...new Set(places.map(p => (isObj(p) ? text(p.bedId) : '')).filter(Boolean))];
    return ids.length === 1 ? ids[0] : null;
  }

  function isFeedingCode(code) {
    if (code === 'paleTop') {
      return true;
    }
    return Boolean(G && G.problems && G.problems[code] && G.problems[code].element);
  }

  function problemLabel(code) {
    if (F.PROBLEMS && F.PROBLEMS[code] && F.PROBLEMS[code].label) {
      return F.PROBLEMS[code].label;
    }
    return code;
  }

  function isTicked(row) {
    return isObj(row) && isObj(row.tick) && typeof row.tick.on === 'string' && Boolean(A.dayOf(row.tick.on));
  }

  function wordSlug(words) {
    const clean = text(words).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return clean.slice(0, 48) || 'job';
  }

  function jobId(gardenId, day, key, words) {
    const walkKey = K.keyOf(gardenId, day);
    const cleanKey = text(key);
    if (!cleanKey) {
      throw Error('Choose a key for the walk job.');
    }
    const cleanWords = text(words);
    if (!cleanWords) {
      throw Error('A task needs words.');
    }
    return 'walk|' + walkKey + '|' + cleanKey + '|' + wordSlug(cleanWords);
  }

  function findByKeyOrId(book, walkKey, findId) {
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

  function moveJob(move, week) {
    if (!isObj(move) || !given(move.id)) {
      return null;
    }
    const id = text(move.id);
    const isHand = HAND_MOVE_IDS.has(id) || move.lever === 'hand' || move.by === 'By hand' || move.hand === true;
    if (!isHand) {
      return null;
    }
    let words = text(move.text);
    if (!words) {
      if (id === 'more') {
        words = Number.isFinite(move.keep) ? 'Leave ' + (move.keep + 1) + ' fruit on each new cluster' : 'Leave one more fruit on each new cluster';
      } else if (id === 'fewer') {
        words = Number.isFinite(move.keep) ? 'Leave ' + (move.keep - 1) + ' fruit on each new cluster' : 'Leave one fewer fruit on each new cluster';
      } else if (id === 'leaf') {
        words = 'Take 2 extra leaves a plant';
      } else if (id === 'small') {
        words = 'Pick cucumbers small, take off bent fruit';
      } else {
        words = text(move.how) || text(move.label);
      }
    }
    if (!words) {
      return null;
    }
    const leadCrop = isObj(week) && isObj(week.move) && isObj(week.move.lead) ? text(week.move.lead.crop) : '';
    const moveCrop = text(move.crop) || leadCrop;
    const crop = text(move.cropLabel) || moveCrop;
    const note = text(move.note) || ('This week’s move' + (crop ? ', ' + crop : ''));
    const key = moveCrop ? 'move:' + id + ':' + moveCrop : 'move:' + id;
    return { key, text: words, note, bedId: text(move.bedId) || null };
  }

  /** Jobs this walk gives today, in order: [{ key, text, note, bedId }]. Leaks keep their existing To do. */
  function jobsOf(book, gardenId, day, opts = {}) {
    const walkKey = K.keyOf(gardenId, day);
    const walk = mapOf(mapOf(book && book.walks)[walkKey]);
    const week = isObj(opts) ? opts.week : null;
    const move = isObj(opts) ? opts.move : null;
    const beds = isObj(opts) ? opts.beds : null;
    const out = [];
    const seen = new Set();
    const add = (key, words, note = '', bedId = null) => {
      const k = text(key);
      const t = text(words);
      if (!k || !t || seen.has(k)) {
        return;
      }
      seen.add(k);
      out.push({ key: k, text: t, note: text(note), bedId: text(bedId) || null });
    };

    // 1. Hand-work steering move for this week.
    const mv = moveJob(move, week);
    if (mv) {
      add(mv.key, mv.text, mv.note, mv.bedId);
    }

    // 2. The week's own crop jobs from F.weekPlan (`week.jobs`).
    if (isObj(week) && Array.isArray(week.jobs)) {
      for (const j of week.jobs) {
        if (!isObj(j) || !given(j.id) || !given(j.crop)) {
          continue;
        }
        const id = text(j.id);
        const crop = text(j.crop);
        const words = text(j.label) || text(j.text) || (F.CROP_WORK && F.CROP_WORK[id] ? F.CROP_WORK[id].label : id);
        add('work:' + id + ':' + crop, words, text(j.because) || text(j.note), text(j.bedId) || null);
      }
    }

    // 3. Cluster suckers seen on any plant row.
    const hasShoot = Object.values(mapOf(walk.plants)).some(p => isObj(p) && Array.isArray(p.signs) && p.signs.includes('shoot'));
    if (hasShoot) {
      add('sign:shoot', 'Snap the suckers off the clusters', '', null);
    }

    // 4. Fruit set dropping (weekly set answer or blossomDrop find).
    for (const [cropKey, setRow] of Object.entries(mapOf(walk.set))) {
      if (isObj(setRow) && setRow.answer === 'dropping') {
        const crop = text(setRow.crop) || cropKey;
        add('set:' + crop, 'Keep every fruit that sets', 'Flowers are dropping', null);
      }
    }
    for (const row of Object.values(mapOf(walk.problems))) {
      if (isObj(row) && (row.code === 'blossomDrop' || row.code === 'flowerDrop')) {
        const crop = text(row.crop) || 'house';
        add('set:' + crop, 'Keep every fruit that sets', 'Flowers are dropping', singleBed(K.placesOf(row)));
      }
    }

    // 5. "Look at the roots": follows F.turgorReading(...).roots (limp with wet ground), not every limp answer.
    for (const [cropKey, row] of Object.entries(mapOf(walk.turgor))) {
      if (!isObj(row) || !F.TURGOR.includes(row.answer)) {
        continue;
      }
      const crop = text(row.crop) || cropKey;
      const meters = Array.isArray(row.meters) ? row.meters : [];
      const read = F.turgorReading(row.answer, { crop, hot: row.hot === true, meters, meter: row.meter });
      if (read && read.roots) {
        const bid = (read.meter && text(read.meter.bedId)) || (meters.length === 1 ? text(meters[0].bedId) : '') || null;
        const wet = meters.filter(m => F.turgorReading(row.answer, { crop, hot: row.hot === true, meter: m }).roots).map(m => ({ bedId: m.bedId }));
        add('roots:' + crop, 'Look at the roots, ' + crop, [formatPlaces(wet, beds), 'Pull one limp plant'].filter(Boolean).join('. '), bid);
      }
    }

    // 6. Soil squeeze in a bed and spot (meter check).
    for (const row of Object.values(mapOf(walk.soil))) {
      if (!isObj(row) || !given(row.bedId) || !given(row.spot)) {
        continue;
      }
      const bid = text(row.bedId);
      const spot = text(row.spot);
      const where = formatPlaces([{ bedId: bid, spot }], beds);
      // Damp soil by a meter that reads above the others: the meter is right, and nothing there needs doing.
      if (row.meter === 'above' && row.feel !== 'dry') continue;
      if (row.feel === 'dry' && row.meter !== 'above') {
        add('soil:' + bid + '|' + spot, 'Check the drip line', where + '. The meter was right', bid);
      } else if (given(row.feel)) {
        add('soil:' + bid + '|' + spot, K.RESEAT_JOB, where + '. The ground is ' + row.feel, bid);
      }
    }

    // 7. Open finds from earlier walks answered same or worse today.
    for (const ans of Object.values(mapOf(walk.answers))) {
      if (!isObj(ans) || (ans.answer !== 'same' && ans.answer !== 'worse')) {
        continue;
      }
      const hit = findByKeyOrId(book, ans.walk, ans.find);
      if (!hit || !ACT[hit.row.code]) {
        continue;
      }
      const fid = text(hit.row.id) || hit.key;
      const places = K.placesOf(hit.row);
      add('find:' + fid, ACT[hit.row.code], formatPlaces(places, beds), singleBed(places));
    }

    // 8. Today's new finds.
    const samples = mapOf(walk.samples);
    for (const [pkey, row] of Object.entries(mapOf(walk.problems))) {
      if (!isObj(row) || !given(row.code)) {
        continue;
      }
      const fid = text(row.id) || pkey;
      const places = K.placesOf(row);
      const where = formatPlaces(places, beds);
      const bid = singleBed(places);
      const hasSampleOf = kind => Boolean(
        (isObj(samples[pkey + '|' + kind]) && samples[pkey + '|' + kind].kind === kind)
        || (row.id && isObj(samples[row.id + '|' + kind]) && samples[row.id + '|' + kind].kind === kind)
        || Object.values(samples).some(s => isObj(s) && s.kind === kind && (s.find === pkey || (row.id && s.find === row.id)))
      );
      if (row.code === 'drySpot') {
        add('find:' + fid, 'Check the drip at the dry spot', where, bid);
      } else if (row.code === 'puddle') {
        add('find:' + fid, 'Find where the puddle comes from', where, bid);
      } else if (row.code === 'unknown') {
        if (row.keptUnknown !== true) {
          add('name:' + fid, 'Name what’s in the photos', where, bid);
        }
      } else if (isFeedingCode(row.code)) {
        if (!hasSampleOf('tissue')) {
          const note = [problemLabel(row.code), where].filter(Boolean).join('. ');
          add('sample:' + fid, 'Take a tissue sample', note, bid);
        }
      } else if (row.code === 'bacterialCanker') {
        if (!hasSampleOf('disease')) {
          add('sample:' + fid, 'Send a canker sample to a lab', where, bid);
        }
      } else if (row.severity !== 'few' && ACT[row.code]) {
        add('find:' + fid, ACT[row.code], where, bid);
      }
    }

    // 9. Bag drainage (ounces via drainOf, or band directly).
    const drains = K.drainOf(walk);
    const share = Array.isArray(F.LEACH_SHARE) && F.LEACH_SHARE.length === 2 ? F.LEACH_SHARE : [10, 20];
    const drainCrops = [...new Set([...Object.keys(drains), ...Object.keys(mapOf(walk.drain))])];
    for (const crop of drainCrops) {
      const parsed = drains[crop];
      const raw = mapOf(walk.drain)[crop];
      let band = '';
      if (isObj(parsed) && given(parsed.band)) {
        band = text(parsed.band);
      } else if (isObj(raw) && ['little', 'right', 'much'].includes(raw.band)) {
        band = raw.band;
      } else if (isObj(parsed) && Number.isFinite(parsed.pct)) {
        band = parsed.pct < share[0] ? 'little' : parsed.pct > share[1] ? 'much' : 'right';
      }
      if (band === 'little') {
        add('drain:' + crop, 'Water 1 minute longer', cap(crop) + '. Under a tenth drained', null);
      } else if (band === 'much') {
        add('drain:' + crop, 'Water 1 minute less', cap(crop) + '. Over a fifth drained', null);
      }
    }

    return out;
  }

  function hasWords(row) {
    return isObj(row) && (isObj(row.body) || isObj(row.auto));
  }

  function genText(row) {
    const src = isObj(row && row.auto) ? row.auto : mapOf(row && row.body);
    return text(src.text);
  }

  function isGrowerTextOrNoteEdited(row) {
    return K.walkJobReworded(row);
  }

  /** Write today's walk jobs into waterFeed.tasks on Finish. Same generated words stand under their first day (outdated rows do not count as open and are removed), unedited outdated earlier rows are removed, grower-reworded rows stay beside today's new row, today's unedited row refreshes note/bedId only, and unticked unedited dropped rows from today are pruned. */
  function keepJobs(book, gardenId, day, rows, at) {
    const walkKey = K.keyOf(gardenId, day);
    if (!Array.isArray(rows)) {
      throw Error('Choose the walk jobs to keep.');
    }
    const prefix = 'walk|' + walkKey + '|';
    const outdated = K.outdatedWalkJobs(book);
    const earlierOpenByKey = new Map();
    for (const row of Object.values(mapOf(book && book.tasks))) {
      if (!hasWords(row) || !isObj(row.from) || isTicked(row)) {
        continue;
      }
      const origin = parseWalk(row.from.walk);
      if (origin && origin.gardenId === gardenId && origin.day < day && given(row.from.key)) {
        const k = text(row.from.key);
        const list = earlierOpenByKey.get(k) || [];
        list.push({ origin, row });
        earlierOpenByKey.set(k, list);
      }
    }
    for (const list of earlierOpenByKey.values()) {
      list.sort((a, b) => a.origin.day.localeCompare(b.origin.day) || String(a.row.id).localeCompare(String(b.row.id)));
    }

    let next = book || {};
    const wanted = new Set();
    for (const item of rows) {
      if (!isObj(item)) {
        continue;
      }
      const key = text(item.key);
      const words = text(item.text);
      if (!key || !words) {
        throw Error('A task needs words.');
      }
      const note = text(item.note);
      const bedId = text(item.bedId) || null;
      const earlierList = earlierOpenByKey.get(key) || [];
      const sameWords = [];
      const diffWords = [];
      for (const entry of earlierList) {
        if (outdated.has(entry.row.id)) {
          next = K.removeTask(next, entry.row.id);
          continue;
        }
        if (genText(entry.row) === words) {
          sameWords.push(entry);
        } else {
          diffWords.push(entry);
        }
      }
      for (const entry of diffWords) {
        const cur = mapOf(next.tasks)[entry.row.id];
        if (isObj(cur) && !isTicked(cur) && !isGrowerTextOrNoteEdited(cur)) {
          next = K.removeTask(next, cur.id);
        }
      }
      if (sameWords.length) {
        continue;
      }
      const id = jobId(gardenId, day, key, words);
      wanted.add(id);
      const existing = mapOf(next.tasks)[id];
      if (isObj(existing)) {
        if (!isTicked(existing) && !isObj(existing.body) && isObj(existing.from) && existing.from.walk === walkKey) {
          next = K.refreshWalkTask(next, id, { walk: walkKey, note, bedId, at });
        }
        continue;
      }
      next = K.walkTask(next, {
        id,
        text: words,
        note,
        gardenId,
        bedId,
        date: day,
        from: { walk: walkKey, key },
        at
      });
    }

    for (const [id, row] of Object.entries(mapOf(next.tasks))) {
      if (!isObj(row)) {
        continue;
      }
      const fromThisWalk = (isObj(row.from) && row.from.walk === walkKey) || id.startsWith(prefix);
      if (!fromThisWalk || wanted.has(id) || isTicked(row) || isGrowerTextOrNoteEdited(row)) {
        continue;
      }
      next = K.removeTask(next, id);
    }

    return next;
  }

  /** The problem a job came from. One that is no better gives its job on a later walk than the one it was found on. */
  const problemOn = (walk, id) => Object.entries(mapOf(walk && walk.problems)).find(([key, row]) => isObj(row) && (row.id === id || key === id))?.[1];
  const kindOf = task => (task.from ? task.from.key.split(':')[0] : '');
  function findOf(book, task) {
    const [walk, id] = [task.from?.walk, task.from?.key.slice(kindOf(task).length + 1)];
    return problemOn(mapOf(book.walks)[walk], id) || K.walks(book, task.gardenId).map(w => problemOn(w, id)).findLast(Boolean) || null;
  }
  /** A problem answered gone on a day's walk takes its open job with it, unless the grower has put the job in other words. */
  function withoutGone(book, gardenId, day) {
    const answers = Object.values(mapOf(mapOf(mapOf(book.walks)[K.keyOf(gardenId, day)]).answers));
    const gone = answers.filter(row => row?.answer === 'gone').map(row => problemOn(mapOf(book.walks)[row.walk], row.find)).filter(Boolean);
    return K.tasks(book).reduce((next, t) => {
      const over = t.gardenId === gardenId && !t.done && ['find', 'sample', 'name'].includes(kindOf(t)) && gone.includes(findOf(book, t));
      return over && !K.walkJobReworded(next.tasks[t.id]) ? K.removeTask(next, t.id) : next;
    }, book);
  }

  /** The record as the end of a walk leaves it: keepJobs says which earlier job stands and which gives way, then what was answered gone. */
  const keepWeek = (book, gardenId, day, rows, at) => withoutGone(keepJobs(book, gardenId, day, rows, at), gardenId, day);

  /** What "What got done?" lists: open non-outdated walk jobs before `day` (oldest first, folding copies with the same key and generated words), then grower's own open To dos for the house. Leaves out leaks with their own open card. */
  function dueJobs(book, gardenId, day) {
    K.keyOf(gardenId, day);
    const openLeakIds = new Set();
    for (const w of K.walks(book, gardenId)) {
      for (const [id, leak] of Object.entries(mapOf(w.leaks))) {
        if (isObj(leak) && leak.result === 'found' && !given(leak.fixedOn) && !given(leak.fixedAt)) {
          openLeakIds.add(id);
        }
      }
    }
    const outdated = K.outdatedWalkJobs(book);
    const walksByKey = new Map();
    const own = [];
    for (const row of Object.values(mapOf(book && book.tasks))) {
      if (!hasWords(row) || isTicked(row)) {
        continue;
      }
      if (openLeakIds.has(row.id) || outdated.has(row.id)) {
        continue;
      }
      const body = isObj(row.body) ? row.body : row.auto;
      const origin = isObj(row.from) && given(row.from.walk) ? parseWalk(row.from.walk) : null;
      const inHouse = body.gardenId === gardenId || (origin && origin.gardenId === gardenId);
      if (!inHouse) {
        continue;
      }
      if (origin) {
        if (origin.gardenId === gardenId && origin.day < day && given(row.from.key)) {
          const k = text(row.from.key) + '|' + genText(row);
          const prev = walksByKey.get(k);
          if (!prev || origin.day < prev.sortDay || (origin.day === prev.sortDay && String(row.id).localeCompare(String(prev.task.id)) < 0)) {
            walksByKey.set(k, { sortDay: origin.day, task: K.taskOf(row) });
          }
        }
      } else if (!given(row.created) || row.created <= day) {
        own.push({ sortDay: text(row.created), task: K.taskOf(row) });
      }
    }
    const fromWalks = [...walksByKey.values()];
    fromWalks.sort((a, b) => a.sortDay.localeCompare(b.sortDay) || a.task.id.localeCompare(b.task.id));
    own.sort((a, b) => a.sortDay.localeCompare(b.sortDay) || a.task.id.localeCompare(b.task.id));
    return fromWalks.map(x => x.task).concat(own.map(x => x.task));
  }

  /** Ticked `work:<job id>:<crop>` jobs for a house (or all houses), omitting sibling rows closed with another ticked copy and counting overlapping offline copies once, in the shape js/walklog.js job() keeps. */
  function jobReplies(book, gardenId) {
    const taskMap = mapOf(book && book.tasks);
    const groups = new Map();
    for (const row of Object.values(taskMap)) {
      if (!isObj(row) || !isObj(row.from) || !isTicked(row)) {
        continue;
      }
      const leaderId = text(mapOf(row.tick).with);
      if (leaderId && isTicked(taskMap[leaderId])) {
        continue;
      }
      const key = text(row.from.key);
      if (!key.startsWith('work:')) {
        continue;
      }
      const origin = parseWalk(row.from.walk);
      const body = isObj(row.body) ? row.body : mapOf(row.auto);
      const house = (origin && origin.gardenId) || text(body.gardenId);
      if (given(gardenId) && house !== gardenId && body.gardenId !== gardenId) {
        continue;
      }
      const rest = key.slice('work:'.length);
      const idx = rest.indexOf(':');
      if (idx <= 0 || idx === rest.length - 1) {
        continue;
      }
      const id = rest.slice(0, idx);
      const crop = rest.slice(idx + 1);
      const originDay = (origin && origin.day) || text(row.created) || row.tick.on;
      const gKey = house + '|' + id + '|' + crop;
      const list = groups.get(gKey) || [];
      list.push({ id, crop, originDay, date: row.tick.on });
      groups.set(gKey, list);
    }
    const out = [];
    for (const list of groups.values()) {
      list.sort((a, b) => a.originDay.localeCompare(b.originDay) || a.date.localeCompare(b.date));
      let lastEnd = '';
      for (const cur of list) {
        if (lastEnd && (cur.originDay < lastEnd || cur.date === lastEnd)) {
          if (cur.date > lastEnd) {
            lastEnd = cur.date;
          }
          continue;
        }
        out.push({ id: cur.id, crop: cur.crop, reply: 'done', date: cur.date });
        lastEnd = cur.date;
      }
    }
    out.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id) || a.crop.localeCompare(b.crop));
    return out;
  }

  // A tomato takes some seven weeks from planting out to reach the wire: before the sixth there is no vine to lower.
  const LOWER_FROM_DAYS = 42;
  /**
   * The tomato rows of a house that are leaned and lowered, bed by bed, and which of them are still to do. The question on the walk opens the
   * job, and a row stays open until it is lowered or the next walk asks again. How high the vines stand is not known here, so nothing is ever late.
   * Only rows old enough on the day of the question count until it is asked again.
   * asked: the question is before the grower on this day's walk, or was passed on it and not kept yet.
   * Returns { rows: [{ key, bedId, row, of, cherry, last, days, before, waiting }], waiting }: the day a row was last lowered, how many
   * days ago, and the same for the time before today.
   */
  function lowering(eng, book, gardenId, day, asked) {
    const on = E.s2d(day), days = K.loweredOn(book, gardenId, day), rows = [];
    const round = asked ? day : K.walks(book, gardenId).filter(w => w.date <= day && K.passed(book, gardenId, w.date).includes('lowered')).at(-1)?.date;
    const from = round ? E.s2d(round) : on;   // a row that comes of age after the question was asked waits for the next walk
    for (const bed of (eng.plan.beds || []).filter(b => b.gardenId === gardenId && b.active !== false)) {
      if (!['heated', 'tunnel'].includes(eng.envOf(bed))) continue;
      const byRow = new Map();
      for (const r of eng.cropsAt(bed.id, on)) {
        const crop = F.moveCropOf(eng, { crop: F.cropKeyOf(r), cropId: r.planting.cropId });
        if (!['tomato', 'cherry'].includes(crop) || E.dayDiff(from, r.field) < LOWER_FROM_DAYS) continue;
        const at = eng.footprint(r.planting, r)?.rows || { start: 0, count: Math.max(1, Math.round(r.rows) || 1), total: Math.max(1, Math.round(r.rows) || 1) };
        for (let row = at.start + 1; row <= at.start + at.count; row++) {
          const had = byRow.get(row), field = E.d2s(r.field);
          byRow.set(row, { of: Math.max(had?.of || 0, at.total), cherry: crop === 'cherry' && had?.cherry !== false, planted: had && had.planted < field ? had.planted : field });
        }
      }
      for (const [row, { of, cherry, planted }] of [...byRow].sort((a, b) => a[0] - b[0])) {
        const key = K.rowKeyOf(bed.id, row), when = (days.get(key) || []).filter(d => d >= planted);   // an earlier crop's rows say nothing about this one
        const last = when.at(-1) || null, prior = when.findLast(d => d < day), since = d => (d ? E.dayDiff(on, E.s2d(d)) : null);
        rows.push({ key, bedId: bed.id, row, of, cherry, last, days: since(last), before: since(prior), waiting: Boolean(round) && (!last || last < round) });
      }
    }
    return { rows, waiting: rows.filter(x => x.waiting) };
  }

  const api = { ACT, LOWER_FROM_DAYS, lowering, jobId, jobsOf, keepJobs, withoutGone, keepWeek, kindOf, findOf, dueJobs, jobReplies };
  if (node) {
    module.exports = api;
  }
  root.LRFWalkJobs = api;
})(typeof self !== 'undefined' ? self : globalThis);
