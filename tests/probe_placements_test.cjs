'use strict';
/* Unit and integration tests for Ecowitt dated probe placements, offline merges, Undo, and attribution (#306). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const [APP = REPO, PLAN = path.join(REPO, 'tests/farm/data/backup-plan.json')] = process.argv.slice(2);
const EQ = require(path.join(APP, 'js/equipment.js'));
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

finished = true;
