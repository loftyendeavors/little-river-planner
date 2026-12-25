'use strict';
/* Unit and integration tests for Ecowitt dated probe placements, offline merges, Undo, and attribution (#306). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const [APP = REPO, PLAN = path.join(REPO, 'tests/farm/data/backup-plan.json')] = process.argv.slice(2);
const EQ = require(path.join(APP, 'js/equipment.js'));
const K = require(path.join(APP, 'js/walklog.js'));
const M = require(path.join(APP, 'js/merge.js'));
const IO = require(path.join(APP, 'js/planio.js'));
const SH = require(path.join(__dirname, 'plan_shape.cjs'));

const results = [];
const failed = [];
const details = [];
let finished = false;

process.on('exit', () => {
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, details, finished }));
});

function check(name, fn) {
  results.push(name);
  try {
    fn();
  } catch (err) {
    failed.push(name);
    details.push({ name, error: String(err && err.message || err).slice(0, 400) });
  }
}

const rawPlan = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const split = IO.split(rawPlan);
const baseFarm = { ...split.core, lrfNext: { ...(split.core.lrfNext || {}), waterFeed: {} } };
const g1 = { id: 'g-1', name: 'North block', type: 'field' };
const g2 = { id: 'g-2', name: 'South block', type: 'tunnel' };
const bedA = { id: 'b-a', gardenId: g1.id, bed: 'Bed A', active: true };
const bedB = { id: 'b-b', gardenId: g1.id, bed: 'Bed B', active: true };
const bedC = { id: 'b-c', gardenId: g1.id, bed: 'Bed C', active: true };
const bedD = { id: 'b-d', gardenId: g2.id, bed: 'Bed D', active: true };
const zoneA = { id: 'z-a', gardenId: g1.id, name: 'Zone 1', beds: [bedA.id] };
const zoneB = { id: 'z-b', gardenId: g1.id, name: 'Zone 2', beds: [bedB.id, bedC.id] };
const zoneOpen = { id: 'z-open', gardenId: g1.id, name: 'Open zone', beds: [] };

const testPlan = {
  ...baseFarm,
  gardens: [g1, g2],
  beds: [bedA, bedB, bedC, bedD]
};
const baseBook = {
  zones: { [zoneA.id]: zoneA, [zoneB.id]: zoneB, [zoneOpen.id]: zoneOpen }
};
let seq = 0;
const makeCtx = (prefix = 'pl') => ({
  plan: testPlan,
  book: baseBook,
  uid: () => `${prefix}-${++seq}`
});

const asFile = plan => ({
  ...IO.join(plan, split.attic),
  lrfNextKeep: {
    v: 1,
    savedAt: '2027-05-15T18:00:00.000Z',
    device: 'dev-a',
    keep: { waterFeed: plan.lrfNext.waterFeed }
  }
});

check('move at noon keeps backfilled 11:55 reading on old bed and attributes 12:00 reading to new bed', () => {
  const ctx = makeCtx('noon');
  const step1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    depthIn: 4,
    distanceTapeIn: 6,
    startAt: '2027-05-15T08:00:00Z',
    note: 'Shallow shoulder install'
  }, ctx);
  assert.equal(step1.placed.depthIn, 4);
  assert.equal(step1.placed.distanceTapeIn, 6);
  const step2 = EQ.moveProbe(step1.book, step1.placed.id, {
    bedId: bedB.id,
    zoneId: zoneB.id,
    depthIn: 8,
    distanceTapeIn: 3,
    startAt: '2027-05-15T12:00:00Z'
  }, ctx);
  assert.equal(step2.previous.endAt, '2027-05-15T12:00:00.000Z');
  assert.equal(step2.placed.startAt, '2027-05-15T12:00:00.000Z');
  assert.equal(step2.placed.reason, 'moved');
  assert.equal(step2.placed.priorPlacementId, step1.placed.id);

  const before = EQ.resolvePlacement(step2.book, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    observedAt: '2027-05-15T07:55:00Z',
    collectedAt: '2027-05-15T16:00:00Z'
  });
  assert.equal(before.status, 'unplaced');

  const backfilled = EQ.resolvePlacement(step2.book, {
    gatewayId: 'clock-house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    observedAt: '2027-05-15T11:55:00Z',
    collectedAt: '2027-05-15T16:00:00Z',
    capture: 'backfill'
  });
  assert.equal(backfilled.status, 'matched');
  assert.equal(backfilled.placement.bedId, bedA.id);
  assert.equal(backfilled.placement.zoneId, zoneA.id);
  assert.equal(backfilled.placement.depthIn, 4);
  assert.equal(backfilled.placement.distanceTapeIn, 6);
  assert.equal(EQ.describePlacement(backfilled.placement, testPlan, step2.book).geometry, '4 in deep · 6 in from drip tape');

  const atNoon = EQ.resolvePlacement(step2.book, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    observedAt: '2027-05-15T12:00:00Z',
    collectedAt: '2027-05-15T12:01:00Z'
  });
  assert.equal(atNoon.status, 'matched');
  assert.equal(atNoon.placement.bedId, bedB.id);
  assert.equal(atNoon.placement.depthIn, 8);
  assert.equal(atNoon.placement.distanceTapeIn, 3);

  const step3 = EQ.moveProbe(step2.book, step2.placed.id, {
    bedId: bedC.id,
    startAt: '2027-05-15T15:00:00Z'
  }, ctx);
  assert.equal(step3.placed.depthIn, null);
  assert.equal(step3.placed.distanceTapeIn, null);
  assert.equal(step3.placed.zoneId, null);
});

check('collector source identity (gatewayId slug and ch_soil_ec_temp_hum alias) matches human gateway placement', () => {
  const ctx = makeCtx('alias');
  const { book } = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch3',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const attributed = EQ.attributeReadings([
    {
      id: 'r-alias',
      gatewayId: 'clock-house',
      channel: 'ch_soil_ec_temp_hum3',
      observedAt: '2027-05-15T10:30:00Z',
      collectedAt: '2027-05-15T10:35:00Z'
    },
    {
      id: 'r-bad-collected',
      gatewayId: 'clock-house',
      channel: 'ch_soil_ec_temp_hum3',
      collectedAt: '2027-05-15T10:35:00Z'
    }
  ], book);
  assert.equal(attributed[0].status, 'matched');
  assert.equal(attributed[0].placement.bedId, bedA.id);
  assert.equal(attributed[1].status, 'unplaced');
});

check('second gateway on the same channel stays isolated in placements, conflicts and attribution', () => {
  const ctx = makeCtx('gw');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const s2 = EQ.placeProbe(s1.book, {
    gateway: 'South hub',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g2.id,
    bedId: bedD.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  assert.deepEqual(EQ.placementConflicts(s2.book), []);
  assert.equal(EQ.resolvePlacement(s2.book, { gateway: 'Clock house', channel: 'soil_moisture_ec_ch1', observedAt: '2027-05-15T09:00:00Z' }).placement.bedId, bedA.id);
  assert.equal(EQ.resolvePlacement(s2.book, { gateway: 'South hub', channel: 'soil_moisture_ec_ch1', observedAt: '2027-05-15T09:00:00Z' }).placement.bedId, bedD.id);
});

check('channel reuse rejects implicit placeProbe when probeId is absent and succeeds via relinkChannel or matching probeId', () => {
  const ctx = makeCtx('relink');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const ended = EQ.endPlacement(s1.book, s1.placed.id, '2027-05-15T10:00:00Z', ctx);
  assert.throws(() => EQ.placeProbe(ended.book, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T11:00:00Z'
  }, ctx), /relink/);

  assert.throws(() => EQ.relinkChannel(ended.book, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T11:00:00Z'
  }, { ...ctx, confirmed: false }), /Confirm/);

  const relinked = EQ.relinkChannel(ended.book, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T11:00:00Z'
  }, { ...ctx, confirmed: true });
  assert.equal(relinked.placed.reason, 'relinked');
  assert.equal(relinked.placed.priorPlacementId, null);

  const hw1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    probeId: 'sensor-a1',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const hwEnded = EQ.endPlacement(hw1.book, hw1.placed.id, '2027-05-15T10:00:00Z', ctx);
  const hwReused = EQ.placeProbe(hwEnded.book, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    probeId: 'sensor-a1',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T11:00:00Z'
  }, ctx);
  assert.equal(hwReused.placed.bedId, bedB.id);
  assert.throws(() => EQ.placeProbe(hwEnded.book, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    probeId: 'sensor-b2',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T11:00:00Z'
  }, ctx), /relink/);
});

check('concurrent offline edits survive merge and overlapping windows stay conflict-unresolved without guessing', () => {
  const ctxA = makeCtx('devA');
  const ctxB = makeCtx('devB');
  const initial = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctxA);
  const mineWf = EQ.moveProbe(initial.book, initial.placed.id, {
    bedId: bedB.id,
    startAt: '2027-05-15T12:00:00Z'
  }, ctxA).book;
  const theirsMove = EQ.moveProbe(initial.book, initial.placed.id, {
    bedId: bedC.id,
    startAt: '2027-05-15T12:30:00Z'
  }, ctxB);
  const planOf = wf => ({ ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: wf } });
  const joined = M.merge(planOf(initial.book), planOf(mineWf), planOf(theirsMove.book));
  assert.equal(joined.ok, true, joined.why);
  const mergedBook = joined.plan.lrfNext.waterFeed;
  const conflicts = EQ.placementConflicts(mergedBook);
  assert.ok(conflicts.length >= 1, 'expected overlapping placement conflicts after concurrent offline moves');

  const disputed = EQ.resolvePlacement(mergedBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    observedAt: '2027-05-15T13:00:00Z'
  });
  assert.equal(disputed.status, 'conflict');
  assert.equal(disputed.placement, null);
  assert.equal(disputed.matches.length, 2);

  const beforeConflict = EQ.resolvePlacement(mergedBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    observedAt: '2027-05-15T10:00:00Z'
  });
  assert.equal(beforeConflict.status, 'matched');
  assert.equal(beforeConflict.placement.bedId, bedA.id);

  const resolvedBook = {
    ...mergedBook,
    voids: { ...mergedBook.voids, [theirsMove.placed.id]: true }
  };
  const reconciled = EQ.moveProbe(initial.book, initial.placed.id, {
    bedId: bedB.id,
    startAt: '2027-05-15T12:00:00Z'
  }, makeCtx('adj')).book;
  assert.deepEqual(EQ.placementConflicts(reconciled), []);
  assert.ok(Object.keys(resolvedBook.probePlacements).length >= 2);
});

check('garden mismatch between a reading and matched placement stays unresolved', () => {
  const ctx = makeCtx('mismatch');
  const { book } = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const res = EQ.resolvePlacement(book, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g2.id,
    observedAt: '2027-05-15T09:00:00Z'
  });
  assert.equal(res.status, 'conflict');
  assert.equal(res.reason, 'garden-mismatch');
  assert.equal(res.placement, null);
});

check('renamed or removed beds and zones preserve historical placement labels', () => {
  const ctx = makeCtx('hist');
  const { placed, book } = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    depthIn: 6,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const renamedPlan = {
    ...testPlan,
    beds: testPlan.beds.map(b => (b.id === bedA.id ? { ...b, bed: 'Bed A-East' } : b))
  };
  const renamedBook = {
    ...book,
    zones: { ...book.zones, [zoneA.id]: { ...zoneA, name: 'Main drip line' } }
  };
  const renamedDesc = EQ.describePlacement(placed, renamedPlan, renamedBook);
  assert.equal(renamedDesc.bedDisplay, 'Bed A-East');
  assert.equal(renamedDesc.bedRemoved, false);
  assert.equal(renamedDesc.zoneDisplay, 'Main drip line');
  assert.equal(renamedDesc.zoneRemoved, false);

  const archivedPlan = {
    ...testPlan,
    beds: testPlan.beds.map(b => (b.id === bedA.id ? { ...b, active: false } : b))
  };
  const deletedPlan = {
    ...testPlan,
    beds: testPlan.beds.filter(b => b.id !== bedA.id)
  };
  const deletedBook = { ...book, zones: {} };
  const archivedDesc = EQ.describePlacement(placed, archivedPlan, deletedBook);
  assert.equal(archivedDesc.bedRemoved, true);
  assert.equal(archivedDesc.bedDisplay, 'Bed A (removed)');
  assert.equal(archivedDesc.zoneRemoved, true);
  assert.equal(archivedDesc.zoneDisplay, 'Zone 1 (removed)');

  const splicedDesc = EQ.describePlacement(placed, deletedPlan, deletedBook);
  assert.equal(splicedDesc.bedRemoved, true);
  assert.equal(splicedDesc.bedDisplay, 'Bed A (removed)');

  const noZonePlaced = EQ.placeProbe(baseBook, {
    gateway: 'South hub',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx).placed;
  assert.equal(EQ.describePlacement(noZonePlaced, testPlan, baseBook).zoneDisplay, 'No zone linked');
});

check('legacy garden-only readings remain unplaced and visible without automated reassignment', () => {
  const ctx = makeCtx('legacy');
  const { book } = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T10:00:00Z'
  }, ctx);
  const legacyRow = {
    id: 'soil-legacy-1',
    gardenId: g1.id,
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    kind: 'soilmoisture',
    value: 29,
    unit: '%',
    at: '2027-05-14T15:00:00.000Z'
  };
  const res = EQ.resolvePlacement({ ...book, soil: { [legacyRow.id]: legacyRow } }, legacyRow, legacyRow.at);
  assert.equal(res.status, 'unplaced');
  assert.equal(res.placement, null);
});

check('invalid assignments, out-of-range measurements and hardware identifiers are rejected', () => {
  const ctx = makeCtx('invalid');
  const { placed, book } = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneOpen.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  assert.equal(placed.zoneId, zoneOpen.id);

  assert.throws(() => EQ.placeProbe(book, {
    gateway: 'Clock house',
    channel: 'soil_ch1',
    gardenId: g1.id,
    bedId: bedB.id,
    startAt: '2027-05-15T09:00:00Z'
  }, { ...ctx, allowReuse: true }), /already has a placement/);

  assert.throws(() => EQ.endPlacement(book, placed.id, '2027-05-15T07:00:00Z', ctx), /after/);
  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedD.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx), /active bed in this garden/);
  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedB.id,
    zoneId: zoneA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx), /serves other beds/);
  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedA.id,
    depthIn: -1,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx), /between 0 and 72/);
  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedA.id,
    distanceTapeIn: 150,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx), /between 0 and 120/);
  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch2',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00'
  }, ctx), /timezone/);
  for (const bad of ['AA:BB:CC:DD:EE:FF', 'AA-BB-CC-DD-EE-FF', '001122334455', '123456789012345']) {
    assert.throws(() => EQ.placeProbe(baseBook, {
      gateway: bad,
      channel: 'soil_ch2',
      gardenId: g1.id,
      bedId: bedA.id,
      startAt: '2027-05-15T08:00:00Z'
    }, ctx), /MAC addresses or IMEIs|stable name/);
    assert.throws(() => EQ.placeProbe(baseBook, {
      gateway: 'Clock house',
      channel: 'soil_ch3',
      probeId: bad,
      gardenId: g1.id,
      bedId: bedA.id,
      startAt: '2027-05-15T08:00:00Z'
    }, ctx), /MAC addresses or IMEIs/);
  }
  const inverted = [{
    id: 'bad-inv-1',
    gateway: 'Clock house',
    gatewayId: 'clock-house',
    channel: 'soil_ch1',
    probeId: null,
    gardenId: g1.id,
    bedId: bedA.id,
    bedLabel: 'Bed A',
    zoneId: null,
    zoneName: null,
    depthIn: null,
    distanceTapeIn: null,
    startAt: '2027-05-15T12:00:00.000Z',
    endAt: '2027-05-15T08:00:00.000Z',
    reason: 'placed',
    priorPlacementId: null,
    note: null
  }];
  assert.deepEqual(EQ.placementConflicts(inverted), []);
  assert.equal(EQ.resolvePlacement(inverted, { gateway: 'Clock house', channel: 'soil_ch1', observedAt: '2027-05-15T10:00:00Z' }).status, 'unplaced');
});

check('undoBook restores prior open placement and tombstones undone record across offline merge', () => {
  const ctx = makeCtx('undo');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const s2 = EQ.moveProbe(s1.book, s1.placed.id, {
    bedId: bedB.id,
    zoneId: zoneB.id,
    startAt: '2027-05-15T12:00:00Z'
  }, ctx);

  assert.equal(s2.undoBook.probePlacements[s1.placed.id].endAt, null);
  assert.equal(s2.undoBook.voids[s2.placed.id], true);
  assert.deepEqual(EQ.activePlacements(s2.undoBook).map(p => p.id), [s1.placed.id]);
  const noonAfterUndo = EQ.resolvePlacement(s2.undoBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    observedAt: '2027-05-15T12:05:00Z'
  });
  assert.equal(noonAfterUndo.status, 'matched');
  assert.equal(noonAfterUndo.placement.bedId, bedA.id);

  const planOf = wf => ({ ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: wf } });
  const mergedAfterUndo = M.merge(planOf(s2.book), planOf(s2.undoBook), planOf(s2.book));
  assert.equal(mergedAfterUndo.ok, true, mergedAfterUndo.why);
  assert.equal(mergedAfterUndo.plan.lrfNext.waterFeed.voids[s2.placed.id], true);
  assert.equal(EQ.activePlacements(mergedAfterUndo.plan.lrfNext.waterFeed).some(p => p.id === s2.placed.id), false);

  const s3 = EQ.endPlacement(s2.book, s2.placed.id, '2027-05-15T16:00:00Z', ctx);
  assert.equal(s3.undoBook.probePlacements[s2.placed.id].endAt, null);
});

check('placementBoundaries exposes sorted dated move transitions and ignores voided placements', () => {
  const ctx = makeCtx('bounds');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const s2 = EQ.moveProbe(s1.book, s1.placed.id, {
    bedId: bedB.id,
    startAt: '2027-05-15T12:00:00Z'
  }, ctx);
  const s3 = EQ.endPlacement(s2.book, s2.placed.id, '2027-05-15T16:00:00Z', ctx);
  assert.deepEqual(
    EQ.placementBoundaries(s3.book, { gatewayId: 'clock-house', channel: 'ch_soil_ec_temp_hum1' }),
    ['2027-05-15T08:00:00.000Z', '2027-05-15T12:00:00.000Z', '2027-05-15T16:00:00.000Z']
  );
  const withVoidedMove = EQ.moveProbe(s1.book, s1.placed.id, {
    bedId: bedC.id,
    startAt: '2027-05-15T14:00:00Z'
  }, ctx);
  assert.deepEqual(
    EQ.placementBoundaries(withVoidedMove.undoBook, { gateway: 'Clock house', channel: 'soil_moisture_ec_ch1' }),
    ['2027-05-15T08:00:00.000Z']
  );
});

check('plan_shape.cjs validates active, ended, moved, relinked and undone placement records', () => {
  const ctx = makeCtx('shape');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    zoneId: zoneA.id,
    depthIn: 4,
    distanceTapeIn: 6,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const s2 = EQ.moveProbe(s1.book, s1.placed.id, {
    bedId: bedB.id,
    zoneId: zoneB.id,
    startAt: '2027-05-15T12:00:00Z'
  }, ctx);
  const s3 = EQ.relinkChannel(s2.book, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    probeId: 'sensor-new',
    gardenId: g1.id,
    bedId: bedC.id,
    startAt: '2027-05-15T16:00:00Z',
    note: 'Replacement sensor'
  }, { ...ctx, confirmed: true, replaceActive: true });
  for (const wf of [s1.book, s2.book, s2.undoBook, s3.book, s3.undoBook]) {
    const plan = { ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: wf } };
    assert.deepEqual(SH.check(plan), { unknown: [], wrong: [] });
    assert.deepEqual(SH.check(asFile(plan), '', { attic: IO.CORE_KEYS }), { unknown: [], wrong: [] });
  }
});

check('placementRecord takes optional spot and map point, keeps old spot/point on move, and reads older placements as unknown', () => {
  const ctx = makeCtx('spot');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch1',
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    at: { x: 412.456, y: 205.5 },
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  assert.equal(s1.placed.spot, 'middle');
  assert.deepEqual(s1.placed.at, { x: 412.46, y: 205.5 });
  assert.equal(s1.placed.steppedOut, null);

  const s2 = EQ.moveProbe(s1.book, s1.placed.id, {
    bedId: bedB.id,
    spot: 'back',
    startAt: '2027-05-15T12:00:00Z'
  }, ctx);
  assert.equal(s2.previous.spot, 'middle');
  assert.deepEqual(s2.previous.at, { x: 412.46, y: 205.5 });
  assert.equal(s2.placed.spot, 'back');
  assert.equal(s2.placed.at, null);

  const s3 = EQ.moveProbe(s2.book, s2.placed.id, {
    bedId: bedC.id,
    startAt: '2027-05-15T16:00:00Z'
  }, ctx);
  assert.equal(s3.previous.spot, 'back');
  assert.equal(s3.placed.spot, null);
  assert.equal(s3.placed.at, null);

  const placedOnMap = EQ.placeOnMap(s3.book, s3.placed.id, { x: 0, y: -15.126 });
  assert.deepEqual(placedOnMap.placement.at, { x: 0, y: -15.13 });
  assert.equal(placedOnMap.undoBook.probePlacements[s3.placed.id].at, null);
  const clearedMap = EQ.placeOnMap(placedOnMap.book, s3.placed.id, null);
  assert.equal(clearedMap.placement.at, null);

  assert.throws(() => EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_ch4',
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'front',
    startAt: '2027-05-15T08:00:00Z'
  }, ctx), /door, middle or back/);
  for (const badAt of [{ x: 10 }, { x: NaN, y: 10 }, { x: true, y: 10 }, [10, 20], '10,20']) {
    assert.throws(() => EQ.placeProbe(baseBook, {
      gateway: 'Clock house',
      channel: 'soil_ch5',
      gardenId: g1.id,
      bedId: bedA.id,
      at: badAt,
      startAt: '2027-05-15T08:00:00Z'
    }, ctx), /map point/);
  }

  // Older backup placement without spot, at or steppedOut reads as unknown and keeps working
  const oldPlacement = {
    id: 'legacy-pl-1',
    gateway: 'Clock house',
    gatewayId: 'clock-house',
    channel: 'soil_moisture_ec_ch9',
    probeId: null,
    gardenId: g1.id,
    bedId: bedA.id,
    bedLabel: 'Bed A',
    zoneId: zoneA.id,
    zoneName: 'Zone 1',
    depthIn: 4,
    distanceTapeIn: 6,
    startAt: '2027-05-01T08:00:00.000Z',
    endAt: null,
    reason: 'placed',
    priorPlacementId: null,
    note: null
  };
  const desc = EQ.describePlacement(oldPlacement, testPlan, baseBook);
  assert.equal(desc.spot, null);
  assert.equal(desc.at, null);
  assert.equal(desc.steppedOut, null);
  assert.equal(EQ.isSteppedOut(oldPlacement), false);
  const oldPlan = { ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: { ...baseBook, probePlacements: { [oldPlacement.id]: oldPlacement } } } };
  assert.deepEqual(SH.check(oldPlan), { unknown: [], wrong: [] });
});

check('zoneOfPlacement follows the bed even when zoneId is omitted and updates when a bed moves to its own valve', () => {
  const ctx = makeCtx('zone');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch2',
    gardenId: g1.id,
    bedId: bedB.id,
    spot: 'door',
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  assert.equal(s1.placed.zoneId, null);
  assert.equal(EQ.zoneOfPlacement(s1.placed, s1.book).id, zoneB.id);

  // Bed B gets its own valve later: zone follows from the bed automatically
  const splitBook = {
    ...s1.book,
    zones: {
      [zoneA.id]: zoneA,
      [zoneB.id]: { ...zoneB, beds: [bedC.id] },
      'z-bed-b': { id: 'z-bed-b', gardenId: g1.id, name: 'Bed B valve', beds: [bedB.id] }
    }
  };
  assert.equal(EQ.zoneOfPlacement(s1.placed, splitBook).id, 'z-bed-b');

  // Garden with one whole-garden unspecified zone
  const singleOpenBook = { ...s1.book, zones: { [zoneOpen.id]: zoneOpen } };
  assert.equal(EQ.zoneOfPlacement(s1.placed, singleOpenBook).id, zoneOpen.id);

  // No matching zone returns null without guessing
  assert.equal(EQ.zoneOfPlacement(s1.placed, { zones: {} }), null);
});

check('soil feel disagreeing with a meter steps its placement out until reseated, and survives merge whole', () => {
  const ctx = makeCtx('step');
  const s1 = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch6',
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  // Felt damp where meter reads under dry line (71 vs 76 dry line)
  const dampDisagree = EQ.stepOutFromSoil(s1.book, {
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    feel: 'moist',
    since: '2027-06-28',
    meter: { value: 71, dryLine: 76, fullLine: 84 }
  });
  assert.equal(dampDisagree.steppedOut.length, 1);
  assert.equal(dampDisagree.steppedOut[0].steppedOut.since, '2027-06-28');
  assert.match(dampDisagree.steppedOut[0].steppedOut.why, /dry line/);
  assert.equal(EQ.isSteppedOut(dampDisagree.book.probePlacements[s1.placed.id]), true);

  // Calling again while already stepped out preserves original since
  const secondWalk = EQ.stepOutFromSoil(dampDisagree.book, {
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    feel: 'wet',
    since: '2027-07-05',
    meter: { value: 70, dryLine: 76, fullLine: 84 }
  });
  assert.equal(secondWalk.steppedOut.length, 0);
  assert.equal(secondWalk.book.probePlacements[s1.placed.id].steppedOut.since, '2027-06-28');

  // Reseating clears steppedOut and keeps undoBook
  const reseated = EQ.reseatProbe(dampDisagree.book, s1.placed.id);
  assert.equal(reseated.placement.steppedOut, null);
  assert.equal(EQ.isSteppedOut(reseated.placement), false);
  assert.equal(reseated.undoBook.probePlacements[s1.placed.id].steppedOut.since, '2027-06-28');

  // Felt dry where meter reads full (85 vs 84 full line) steps out; felt dry where meter reads moist does not
  const midAgree = EQ.stepOutFromSoil(reseated.book, {
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    feel: 'dry',
    since: '2027-07-01',
    meter: { value: 80, dryLine: 76, fullLine: 84 }
  });
  assert.equal(midAgree.steppedOut.length, 0);
  const dryDisagree = EQ.stepOutFromSoil(reseated.book, {
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    feel: 'dry',
    since: '2027-07-02',
    meter: { value: 85, dryLine: 76, fullLine: 84 }
  });
  assert.equal(dryDisagree.steppedOut.length, 1);
  assert.match(dryDisagree.steppedOut[0].steppedOut.why, /full/);

  // Moving a stepped-out probe keeps steppedOut on the old placement and clears it on the new one
  const moved = EQ.moveProbe(dryDisagree.book, s1.placed.id, {
    bedId: bedB.id,
    spot: 'door',
    startAt: '2027-07-03T08:00:00Z'
  }, ctx);
  assert.equal(EQ.isSteppedOut(moved.previous), true);
  assert.equal(moved.placed.steppedOut, null);
  assert.throws(() => EQ.reseatProbe(moved.book, s1.placed.id), /already ended/);

  // Plan shape and merge take placement whole with spot, at and steppedOut
  const withPoint = EQ.placeOnMap(dryDisagree.book, s1.placed.id, { x: 100, y: 200 }).book;
  const planOf = wf => ({ ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: wf } });
  assert.deepEqual(SH.check(planOf(withPoint)), { unknown: [], wrong: [] });
  assert.deepEqual(SH.check(asFile(planOf(withPoint)), '', { attic: IO.CORE_KEYS }), { unknown: [], wrong: [] });
  const merged = M.merge(planOf(s1.book), planOf(withPoint), planOf(s1.book));
  assert.equal(merged.ok, true, merged.why);
  assert.equal(merged.plan.lrfNext.waterFeed.probePlacements[s1.placed.id].steppedOut.since, '2027-07-02');
  assert.deepEqual(merged.plan.lrfNext.waterFeed.probePlacements[s1.placed.id].at, { x: 100, y: 200 });

  // Additional meter shapes (pctFull, ratio, feel, contradictory lines) and unspotted placement never stepped out
  assert.match(EQ.soilDisagreesWithMeter('wet', { pctFull: 20, dryLine: 35 }), /dry line/);
  assert.match(EQ.soilDisagreesWithMeter('dry', { pctFull: 96, dryLine: 35 }), /full/);
  assert.match(EQ.soilDisagreesWithMeter('soggy', { ratio: 0.7 }), /dry line/);
  assert.match(EQ.soilDisagreesWithMeter('dry', { ratio: 0.96 }), /full/);
  assert.match(EQ.soilDisagreesWithMeter('moist', { feel: 'dry' }), /dry line/);
  assert.match(EQ.soilDisagreesWithMeter('dry', { feel: 'full' }), /full/);
  assert.equal(EQ.soilDisagreesWithMeter('wet', { value: 70, dryLine: 80, fullLine: 75 }), null);
  const unspotted = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch7',
    gardenId: g1.id,
    bedId: bedA.id,
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const noSpotRes = EQ.stepOutFromSoil(unspotted.book, {
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    feel: 'moist',
    since: '2027-06-28',
    meter: { value: 71, dryLine: 76, fullLine: 84 }
  });
  assert.equal(noSpotRes.steppedOut.length, 0);
});

check('concurrent walk step-out, reseat, map point and probe move on the same placement keep both edits cleanly', () => {
  const ctx = makeCtx('cmerge');
  const planOf = wf => ({ ...testPlan, lrfNext: { ...(testPlan.lrfNext || {}), waterFeed: wf } });
  const basePlaced = EQ.placeProbe(baseBook, {
    gateway: 'Clock house',
    channel: 'soil_moisture_ec_ch8',
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    startAt: '2027-05-15T08:00:00Z'
  }, ctx);
  const pid = basePlaced.placed.id;
  const startPlan = planOf(basePlaced.book);

  // 1. Phone A walks and steps out P while Office B moves P to bed B (both merge directions)
  const phoneABook = K.soil(basePlaced.book, g1.id, '2027-06-28', {
    bedId: bedA.id,
    spot: 'middle',
    feel: 'moist',
    meter: { value: 71, dryLine: 76, fullLine: 84 },
    at: '2027-06-28T09:00:00.000Z'
  });
  const officeBMove = EQ.moveProbe(basePlaced.book, pid, {
    bedId: bedB.id,
    spot: 'door',
    startAt: '2027-06-28T12:00:00Z'
  }, ctx);
  const qid = officeBMove.placed.id;
  for (const [mineBook, theirsBook] of [[phoneABook, officeBMove.book], [officeBMove.book, phoneABook]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0, JSON.stringify(joined.report.items));
    const wf = joined.plan.lrfNext.waterFeed;
    assert.equal(wf.probePlacements[pid].endAt, '2027-06-28T12:00:00.000Z');
    assert.equal(wf.probePlacements[pid].steppedOut.since, '2027-06-28');
    assert.match(wf.probePlacements[pid].steppedOut.why, /dry line/);
    assert.equal(wf.probePlacements[qid].endAt, null);
    assert.equal(wf.probePlacements[qid].steppedOut, null);
    assert.deepEqual(EQ.placementConflicts(wf), []);
    assert.deepEqual(SH.check(joined.plan), { unknown: [], wrong: [] });
    assert.deepEqual(SH.check(asFile(joined.plan), '', { attic: IO.CORE_KEYS }), { unknown: [], wrong: [] });
  }

  // 2. Map point on Phone A vs probe move on Office B (both directions)
  const phoneAMap = EQ.placeOnMap(basePlaced.book, pid, { x: 140, y: 82 }, { now: '2027-06-28T09:10:00.000Z' }).book;
  for (const [mineBook, theirsBook] of [[phoneAMap, officeBMove.book], [officeBMove.book, phoneAMap]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const wf = joined.plan.lrfNext.waterFeed;
    assert.equal(wf.probePlacements[pid].endAt, '2027-06-28T12:00:00.000Z');
    assert.deepEqual(wf.probePlacements[pid].at, { x: 140, y: 82 });
    assert.deepEqual(EQ.placementConflicts(wf), []);
  }

  // 3. Walk step-out on Phone A vs map point on Office B (both directions)
  for (const [mineBook, theirsBook] of [[phoneABook, phoneAMap], [phoneAMap, phoneABook]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.equal(p.endAt, null);
    assert.equal(p.steppedOut.since, '2027-06-28');
    assert.deepEqual(p.at, { x: 140, y: 82 });
  }

  // 4. Step-out at 09:00 vs later reseat at 10:00: later stamp wins in both directions
  const phoneBReseated = EQ.reseatProbe(phoneABook, pid, { now: '2027-06-28T10:00:00.000Z' }).book;
  for (const [mineBook, theirsBook] of [[phoneABook, phoneBReseated], [phoneBReseated, phoneABook]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    assert.equal(joined.plan.lrfNext.waterFeed.probePlacements[pid].steppedOut, null);
  }
  const phoneALaterStep = EQ.stepOutProbe(basePlaced.book, pid, {
    since: '2027-06-28',
    why: 'Felt dry where the meter read full'
  }, { now: '2027-06-28T11:00:00.000Z' }).book;
  for (const [mineBook, theirsBook] of [[phoneALaterStep, phoneBReseated], [phoneBReseated, phoneALaterStep]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    assert.match(joined.plan.lrfNext.waterFeed.probePlacements[pid].steppedOut.why, /full/);
  }

  // 5. Two map points at different times: later wins, including clearing to null
  const mapLater = EQ.placeOnMap(basePlaced.book, pid, { x: 210, y: 95 }, { now: '2027-06-28T10:00:00.000Z' }).book;
  const mapCleared = EQ.placeOnMap(mapLater, pid, null, { now: '2027-06-28T11:00:00.000Z' }).book;
  for (const [mineBook, theirsBook] of [[phoneAMap, mapLater], [mapLater, phoneAMap]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.deepEqual(joined.plan.lrfNext.waterFeed.probePlacements[pid].at, { x: 210, y: 95 });
  }
  for (const [mineBook, theirsBook] of [[mapLater, mapCleared], [mapCleared, mapLater]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.plan.lrfNext.waterFeed.probePlacements[pid].at, null);
  }

  // 6. Legacy placement without #703 fields still merges step-out and move cleanly
  const legacyPlacement = {
    id: 'pl-legacy-merge',
    gateway: 'Clock house',
    gatewayId: 'gw-1',
    channel: 'soil_moisture_ec_ch9',
    probeId: null,
    gardenId: g1.id,
    bedId: bedA.id,
    bedLabel: bedA.bed,
    zoneId: zoneA.id,
    zoneName: zoneA.name,
    depthIn: 4,
    distanceTapeIn: 4,
    startAt: '2027-05-01T08:00:00Z',
    endAt: null,
    reason: 'placed',
    priorPlacementId: null,
    note: null
  };
  const legacyBook = { ...baseBook, probePlacements: { [legacyPlacement.id]: legacyPlacement } };
  const legacyStepped = EQ.stepOutProbe(legacyBook, legacyPlacement.id, {
    since: '2027-06-28',
    why: 'Felt moist where the meter read under its dry line'
  }, { now: '2027-06-28T09:00:00.000Z' }).book;
  const legacyMoved = EQ.moveProbe(legacyBook, legacyPlacement.id, {
    bedId: bedB.id,
    startAt: '2027-06-28T12:00:00Z'
  }, ctx).book;
  const legacyMerged = M.merge(planOf(legacyBook), planOf(legacyStepped), planOf(legacyMoved));
  assert.equal(legacyMerged.ok, true, legacyMerged.why);
  assert.equal(legacyMerged.plan.lrfNext.waterFeed.probePlacements[legacyPlacement.id].endAt, '2027-06-28T12:00:00.000Z');
  assert.equal(legacyMerged.plan.lrfNext.waterFeed.probePlacements[legacyPlacement.id].steppedOut.since, '2027-06-28');

  // 7. Conflicting endAt from two offline moves reports same-box; deletion vs edit keeps edited placement
  const officeAMove = EQ.moveProbe(basePlaced.book, pid, {
    bedId: bedC.id,
    startAt: '2027-06-28T11:30:00Z'
  }, ctx).book;
  const bothMoved = M.merge(startPlan, planOf(officeAMove), planOf(officeBMove.book));
  assert.equal(bothMoved.ok, true, bothMoved.why);
  assert.equal(bothMoved.plan.lrfNext.waterFeed.probePlacements[pid].endAt, '2027-06-28T12:00:00.000Z');
  assert.equal(bothMoved.report.items.some(x => x.kind === 'same-box' && x.path.includes('endAt')), true);

  const removedBook = { ...basePlaced.book, probePlacements: {} };
  const removedVsEdit = M.merge(startPlan, planOf(removedBook), planOf(phoneABook));
  assert.equal(removedVsEdit.ok, true, removedVsEdit.why);
  assert.equal(removedVsEdit.plan.lrfNext.waterFeed.probePlacements[pid].steppedOut.since, '2027-06-28');
  assert.equal(removedVsEdit.report.items.some(x => x.kind === 'kept'), true);
});

check('meter marks join across offline devices: full and refill survive, later day wins, history keeps each entry once (#801 part 2a)', () => {
  const ctx = makeCtx('marksjoin');
  const tzPlan = { ...testPlan, settings: { ...testPlan.settings, timeZone: 'America/New_York' } };
  const planOf = wf => ({ ...tzPlan, lrfNext: { ...(tzPlan.lrfNext || {}), waterFeed: wf } });
  const basePlaced = EQ.placeProbe(baseBook, {
    gateway: 'House A GW',
    channel: 'soil_moisture_ec_ch10',
    gardenId: g1.id,
    bedId: bedA.id,
    spot: 'middle',
    depthIn: 6,
    startAt: '2027-03-10T08:00:00Z'
  }, ctx);
  const pid = basePlaced.placed.id;
  const startPlan = planOf(basePlaced.book);

  // 1. Expected example: laptop marks full at 27%, phone marks refill at 17%, both offline (both orders + file join)
  const laptopFull = EQ.setMark(basePlaced.book, pid, 'full', { reading: 27, at: '2027-03-16' }, { plan: tzPlan }).book;
  const phoneRefill = EQ.setMark(basePlaced.book, pid, 'refill', { reading: 17, at: '2027-03-20' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[laptopFull, phoneRefill], [phoneRefill, laptopFull]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0, JSON.stringify(joined.report.items));
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks, {
      full: { reading: 27, at: '2027-03-16' },
      refill: { reading: 17, at: '2027-03-20' }
    });
    const bands = EQ.bandsFor(p, '2027-03-20', 0.40, { plan: tzPlan });
    assert.equal(bands.source, 'meter');
    assert.equal(bands.pct(25), 92);
    assert.equal(bands.pct(17), 60);
    assert.equal(bands.pct(27), 100);
    assert.deepEqual(SH.check(joined.plan), { unknown: [], wrong: [] });
    assert.deepEqual(SH.check(asFile(joined.plan), '', { attic: IO.CORE_KEYS }), { unknown: [], wrong: [] });
  }
  const fileJoin = M.joinTexts(
    JSON.stringify(asFile(startPlan)),
    JSON.stringify(asFile(planOf(laptopFull))),
    JSON.stringify(asFile(planOf(phoneRefill)))
  );
  assert.equal(fileJoin.ok, true, fileJoin.why);
  assert.deepEqual(fileJoin.plan.lrfNextKeep.keep.waterFeed.probePlacements[pid].marks, {
    full: { reading: 27, at: '2027-03-16' },
    refill: { reading: 17, at: '2027-03-20' }
  });

  // 2. Both devices redo full on different days: later day counts, history keeps both devices' entries once each
  const bothInitial = EQ.setMark(laptopFull, pid, 'refill', { reading: 17, at: '2027-03-20' }, { plan: tzPlan }).book;
  const bothStart = planOf(bothInitial);
  const laptopMay5 = EQ.setMark(bothInitial, pid, 'full', { reading: 28, at: '2027-05-05' }, { plan: tzPlan }).book;
  const phoneMay10 = EQ.setMark(bothInitial, pid, 'full', { reading: 30, at: '2027-05-10' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[laptopMay5, phoneMay10], [phoneMay10, laptopMay5]]) {
    const joined = M.merge(bothStart, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0, JSON.stringify(joined.report.items));
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 30, at: '2027-05-10' });
    assert.deepEqual(p.marks.refill, { reading: 17, at: '2027-03-20' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'full', reading: 28, at: '2027-05-05' },
      { kind: 'full', reading: 30, at: '2027-05-10' }
    ]);
    assert.equal(EQ.bandsFor(p, '2027-04-15', 0.40, { plan: tzPlan }).full, 27);
    assert.equal(EQ.bandsFor(p, '2027-05-07', 0.40, { plan: tzPlan }).full, 28);
    assert.equal(EQ.bandsFor(p, '2027-05-12', 0.40, { plan: tzPlan }).full, 30);
    assert.deepEqual(SH.check(joined.plan), { unknown: [], wrong: [] });
  }

  // 3. Both devices redo refill on different days, and starting unmarked both set full on different days (no prior history)
  const laptopRefMay5 = EQ.setMark(bothInitial, pid, 'refill', { reading: 18, at: '2027-05-05' }, { plan: tzPlan }).book;
  const phoneRefMay12 = EQ.setMark(bothInitial, pid, 'refill', { reading: 19, at: '2027-05-12' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[laptopRefMay5, phoneRefMay12], [phoneRefMay12, laptopRefMay5]]) {
    const joined = M.merge(bothStart, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.refill, { reading: 19, at: '2027-05-12' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'refill', reading: 18, at: '2027-05-05' },
      { kind: 'refill', reading: 19, at: '2027-05-12' }
    ]);
  }
  const phoneFullMar20 = EQ.setMark(basePlaced.book, pid, 'full', { reading: 29, at: '2027-03-20' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[laptopFull, phoneFullMar20], [phoneFullMar20, laptopFull]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 29, at: '2027-03-20' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'full', reading: 29, at: '2027-03-20' }
    ]);
  }

  // 4. Farm-day boundary (9pm EDT Mar 15 = 01:00Z Mar 16 vs calendar day Mar 16), same-day ISO times, and same-day tie
  const mar15Eve = EQ.setMark(basePlaced.book, pid, 'full', { reading: 26, at: '2027-03-16T01:00:00Z' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[mar15Eve, laptopFull], [laptopFull, mar15Eve]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    assert.deepEqual(joined.plan.lrfNext.waterFeed.probePlacements[pid].marks.full, { reading: 27, at: '2027-03-16' });
  }
  const amFull = EQ.setMark(basePlaced.book, pid, 'full', { reading: 26, at: '2027-03-16T11:00:00Z' }, { plan: tzPlan }).book;
  const pmFull = EQ.setMark(basePlaced.book, pid, 'full', { reading: 28, at: '2027-03-16T15:00:00Z' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[amFull, pmFull], [pmFull, amFull]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    assert.deepEqual(joined.plan.lrfNext.waterFeed.probePlacements[pid].marks.full, { reading: 28, at: '2027-03-16T15:00:00.000Z' });
  }
  const sameDayOther = EQ.setMark(basePlaced.book, pid, 'full', { reading: 29, at: '2027-03-16' }, { plan: tzPlan }).book;
  const tied = M.merge(startPlan, planOf(laptopFull), planOf(sameDayOther));
  assert.equal(tied.ok, true, tied.why);
  assert.deepEqual(tied.plan.lrfNext.waterFeed.probePlacements[pid].marks.full, { reading: 29, at: '2027-03-16' });
  assert.equal(tied.report.items.some(x => x.kind === 'same-box' && x.path.slice(-2).join('.') === 'marks.full'), true);

  // 5. Marks survive alongside concurrent moveProbe (endAt) and stepOutFromSoil (steppedOut), and single-sided Undo holds
  const moved = EQ.moveProbe(basePlaced.book, pid, { bedId: bedB.id, spot: 'door', startAt: '2027-04-01T12:00:00Z' }, ctx).book;
  const stepped = EQ.stepOutProbe(basePlaced.book, pid, { since: '2027-03-25', why: 'Felt moist where the meter read under its dry line' }, { now: '2027-03-25T10:00:00Z' }).book;
  for (const [mineBook, theirsBook] of [[laptopFull, moved], [moved, laptopFull]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.equal(p.endAt, '2027-04-01T12:00:00.000Z');
    assert.deepEqual(p.marks.full, { reading: 27, at: '2027-03-16' });
  }
  for (const [mineBook, theirsBook] of [[laptopFull, stepped], [stepped, laptopFull]]) {
    const joined = M.merge(startPlan, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.equal(p.steppedOut.since, '2027-03-25');
    assert.deepEqual(p.marks.full, { reading: 27, at: '2027-03-16' });
  }
  // Undo of a redone mark on one device while the other device redoes the other mark
  const undoneFull = EQ.setMark(bothInitial, pid, 'full', { reading: 30, at: '2027-05-10' }, { plan: tzPlan });
  const startWithRedo = planOf(undoneFull.book);
  const otherRefillRedo = EQ.setMark(undoneFull.book, pid, 'refill', { reading: 19, at: '2027-05-12' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[undoneFull.undoBook, otherRefillRedo], [otherRefillRedo, undoneFull.undoBook]]) {
    const joined = M.merge(startWithRedo, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 27, at: '2027-03-16' });
    assert.deepEqual(p.marks.refill, { reading: 19, at: '2027-05-12' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'refill', reading: 19, at: '2027-05-12' }
    ]);
    // Second-round join is idempotent
    const again = M.merge(planOf(theirsBook), joined.plan, planOf(theirsBook));
    assert.equal(again.ok, true, again.why);
    assert.deepEqual(again.plan.lrfNext.waterFeed.probePlacements[pid].marks, p.marks);
  }
  // 6. Undo of latest mark on one device + backdated mark on the other keeps top mark aligned with history
  const backdated = EQ.setMark(undoneFull.book, pid, 'full', { reading: 28, at: '2027-04-01' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[undoneFull.undoBook, backdated], [backdated, undoneFull.undoBook]]) {
    const joined = M.merge(startWithRedo, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 28, at: '2027-04-01' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'full', reading: 28, at: '2027-04-01' }
    ]);
  }
  // 7. Each device undoes its own single mark -> marks returns to null; legacy placement without marks stays without marks
  const clearedFull = { ...bothInitial, probePlacements: { ...bothInitial.probePlacements, [pid]: { ...bothInitial.probePlacements[pid], marks: { refill: { reading: 17, at: '2027-03-20' } } } } };
  const clearedRefill = { ...bothInitial, probePlacements: { ...bothInitial.probePlacements, [pid]: { ...bothInitial.probePlacements[pid], marks: { full: { reading: 27, at: '2027-03-16' } } } } };
  const bothCleared = M.merge(bothStart, planOf(clearedFull), planOf(clearedRefill));
  assert.equal(bothCleared.ok, true, bothCleared.why);
  assert.equal(bothCleared.plan.lrfNext.waterFeed.probePlacements[pid].marks, null);
  const legacyNoMarks = { ...basePlaced.placed };
  delete legacyNoMarks.marks;
  const legacyBook0 = { ...baseBook, probePlacements: { [pid]: legacyNoMarks } };
  const legacyMap = EQ.placeOnMap(legacyBook0, pid, { x: 10, y: 20 }, { now: '2027-03-15T10:00:00Z' }).book;
  const legacyStep = EQ.stepOutProbe(legacyBook0, pid, { since: '2027-03-15', why: 'Felt moist where the meter read under its dry line' }, { now: '2027-03-15T11:00:00Z' }).book;
  const legacyJoin = M.merge(planOf(legacyBook0), planOf(legacyMap), planOf(legacyStep));
  assert.equal(legacyJoin.ok, true, legacyJoin.why);
  assert.equal('marks' in legacyJoin.plan.lrfNext.waterFeed.probePlacements[pid], false);

  // 8. Downward same-day correction (27 -> 25) in history vs concurrent refill: history preserves source order and out[kind] stays last
  const baseFull27 = planOf(laptopFull);
  const corrected25 = {
    ...laptopFull,
    probePlacements: {
      ...laptopFull.probePlacements,
      [pid]: {
        ...laptopFull.probePlacements[pid],
        marks: {
          full: { reading: 25, at: '2027-03-16' },
          history: [
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 25, at: '2027-03-16' }
          ]
        }
      }
    }
  };
  const addedRefill17 = EQ.setMark(laptopFull, pid, 'refill', { reading: 17, at: '2027-03-20' }, { plan: tzPlan }).book;
  for (const [mineBook, theirsBook] of [[corrected25, addedRefill17], [addedRefill17, corrected25]]) {
    const joined = M.merge(baseFull27, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 25, at: '2027-03-16' });
    assert.deepEqual(p.marks.refill, { reading: 17, at: '2027-03-20' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'full', reading: 25, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' }
    ]);
    const bNow = EQ.bandsFor(p, '2027-03-20', 0.40, { plan: tzPlan });
    assert.equal(bNow.source, 'meter');
    assert.equal(bNow.full, 25);
    assert.equal(bNow.refill, 17);
    assert.equal(bNow.pct(25), 100);
    // And when a later redo supersedes top marks.full, April 15 still reads 25 from history (not rejected 27)
    const laterRedo = EQ.setMark(joined.plan.lrfNext.waterFeed, pid, 'full', { reading: 30, at: '2027-05-10' }, { plan: tzPlan }).placement;
    assert.equal(EQ.bandsFor(laterRedo, '2027-04-15', 0.40, { plan: tzPlan }).full, 25);
    assert.equal(EQ.bandsFor(laterRedo, '2027-05-12', 0.40, { plan: tzPlan }).full, 30);
  }
  // Historical downward same-day correction already behind a newer top mark still preserves source order in both directions
  const correctedWithLater = {
    ...corrected25,
    probePlacements: {
      ...corrected25.probePlacements,
      [pid]: {
        ...corrected25.probePlacements[pid],
        marks: {
          full: { reading: 30, at: '2027-05-10' },
          history: [
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 25, at: '2027-03-16' },
            { kind: 'full', reading: 30, at: '2027-05-10' }
          ]
        }
      }
    }
  };
  for (const [mineBook, theirsBook] of [[correctedWithLater, addedRefill17], [addedRefill17, correctedWithLater]]) {
    const joined = M.merge(baseFull27, planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'full', reading: 25, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'full', reading: 30, at: '2027-05-10' }
    ]);
    assert.equal(EQ.bandsFor(p, '2027-04-15', 0.40, { plan: tzPlan }).full, 25);
  }
  // When base/theirs holds [25, 27] with top 27 and mine switches top back to 25, chosen top mark (25) stays last
  const basePair27 = {
    ...laptopFull,
    probePlacements: {
      ...laptopFull.probePlacements,
      [pid]: {
        ...laptopFull.probePlacements[pid],
        marks: {
          full: { reading: 27, at: '2027-03-16' },
          history: [
            { kind: 'full', reading: 25, at: '2027-03-16' },
            { kind: 'full', reading: 27, at: '2027-03-16' }
          ]
        }
      }
    }
  };
  const theirsPairRefill = {
    ...basePair27,
    probePlacements: {
      ...basePair27.probePlacements,
      [pid]: {
        ...basePair27.probePlacements[pid],
        marks: {
          ...basePair27.probePlacements[pid].marks,
          refill: { reading: 17, at: '2027-03-20' },
          history: [
            ...basePair27.probePlacements[pid].marks.history,
            { kind: 'refill', reading: 17, at: '2027-03-20' }
          ]
        }
      }
    }
  };
  const pinned = M.merge(planOf(basePair27), planOf(corrected25), planOf(theirsPairRefill));
  assert.equal(pinned.ok, true, pinned.why);
  assert.deepEqual(pinned.plan.lrfNext.waterFeed.probePlacements[pid].marks.full, { reading: 25, at: '2027-03-16' });
  assert.deepEqual(pinned.plan.lrfNext.waterFeed.probePlacements[pid].marks.history, [
    { kind: 'full', reading: 27, at: '2027-03-16' },
    { kind: 'full', reading: 25, at: '2027-03-16' },
    { kind: 'refill', reading: 17, at: '2027-03-20' }
  ]);

  // 9. Three-way same-day order merge: start [27, 25]; mine reverses to [25, 27] and redoes May 10 (30); theirs adds refill 17
  // Both join orders must keep [25, 27, refill 17, 30] and read 27 on 2027-04-15
  const start2725 = {
    ...laptopFull,
    probePlacements: {
      ...laptopFull.probePlacements,
      [pid]: {
        ...laptopFull.probePlacements[pid],
        marks: {
          full: { reading: 25, at: '2027-03-16' },
          history: [
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 25, at: '2027-03-16' }
          ]
        }
      }
    }
  };
  const minePutBack27Then30 = {
    ...start2725,
    probePlacements: {
      ...start2725.probePlacements,
      [pid]: {
        ...start2725.probePlacements[pid],
        marks: {
          full: { reading: 30, at: '2027-05-10' },
          history: [
            { kind: 'full', reading: 25, at: '2027-03-16' },
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 30, at: '2027-05-10' }
          ]
        }
      }
    }
  };
  const theirsUnchangedPlusRefill = {
    ...start2725,
    probePlacements: {
      ...start2725.probePlacements,
      [pid]: {
        ...start2725.probePlacements[pid],
        marks: {
          full: { reading: 25, at: '2027-03-16' },
          refill: { reading: 17, at: '2027-03-20' },
          history: [
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 25, at: '2027-03-16' },
            { kind: 'refill', reading: 17, at: '2027-03-20' }
          ]
        }
      }
    }
  };
  for (const [mineBook, theirsBook] of [[minePutBack27Then30, theirsUnchangedPlusRefill], [theirsUnchangedPlusRefill, minePutBack27Then30]]) {
    const joined = M.merge(planOf(start2725), planOf(mineBook), planOf(theirsBook));
    assert.equal(joined.ok, true, joined.why);
    assert.equal(joined.report.items.length, 0);
    const p = joined.plan.lrfNext.waterFeed.probePlacements[pid];
    assert.deepEqual(p.marks.full, { reading: 30, at: '2027-05-10' });
    assert.deepEqual(p.marks.refill, { reading: 17, at: '2027-03-20' });
    assert.deepEqual(p.marks.history, [
      { kind: 'full', reading: 25, at: '2027-03-16' },
      { kind: 'full', reading: 27, at: '2027-03-16' },
      { kind: 'refill', reading: 17, at: '2027-03-20' },
      { kind: 'full', reading: 30, at: '2027-05-10' }
    ]);
    assert.equal(EQ.bandsFor(p, '2027-04-15', 0.40, { plan: tzPlan }).full, 27);
  }
  // Repeated entry [27, 25, 27] keeps the last occurrence so 27 stays after 25
  const repeated272527 = {
    ...start2725,
    probePlacements: {
      ...start2725.probePlacements,
      [pid]: {
        ...start2725.probePlacements[pid],
        marks: {
          full: { reading: 30, at: '2027-05-10' },
          history: [
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 25, at: '2027-03-16' },
            { kind: 'full', reading: 27, at: '2027-03-16' },
            { kind: 'full', reading: 30, at: '2027-05-10' }
          ]
        }
      }
    }
  };
  const joinedRep = M.merge(planOf(start2725), planOf(repeated272527), planOf(theirsUnchangedPlusRefill));
  assert.equal(joinedRep.ok, true, joinedRep.why);
  assert.deepEqual(joinedRep.plan.lrfNext.waterFeed.probePlacements[pid].marks.history, [
    { kind: 'full', reading: 25, at: '2027-03-16' },
    { kind: 'full', reading: 27, at: '2027-03-16' },
    { kind: 'refill', reading: 17, at: '2027-03-20' },
    { kind: 'full', reading: 30, at: '2027-05-10' }
  ]);
  // Both sides change same-day history (so groupPrefer defaults to 't'), while only mine changes top full (27 -> 25): pinTop keeps 25 last
  const theirsAdded26Keep27 = {
    ...laptopFull,
    probePlacements: {
      ...laptopFull.probePlacements,
      [pid]: {
        ...laptopFull.probePlacements[pid],
        marks: {
          full: { reading: 27, at: '2027-03-16' },
          history: [
            { kind: 'full', reading: 26, at: '2027-03-16' },
            { kind: 'full', reading: 27, at: '2027-03-16' }
          ]
        }
      }
    }
  };
  const pinnedBothHist = M.merge(baseFull27, planOf(corrected25), planOf(theirsAdded26Keep27));
  assert.equal(pinnedBothHist.ok, true, pinnedBothHist.why);
  assert.deepEqual(pinnedBothHist.plan.lrfNext.waterFeed.probePlacements[pid].marks.full, { reading: 25, at: '2027-03-16' });
  assert.deepEqual(pinnedBothHist.plan.lrfNext.waterFeed.probePlacements[pid].marks.history, [
    { kind: 'full', reading: 26, at: '2027-03-16' },
    { kind: 'full', reading: 27, at: '2027-03-16' },
    { kind: 'full', reading: 25, at: '2027-03-16' }
  ]);
});

finished = true;
