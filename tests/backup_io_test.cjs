'use strict';
// Backup zip safety (js/zip.js) and restore carry (js/planio.js), exercised in Node.
// usage: node backup_io_test.cjs <app-dir>
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const zlib = require('node:zlib');

const appDir = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const zipSrc = fs.readFileSync(path.join(appDir, 'js/zip.js'), 'utf8');
const PlanIO = require(path.join(appDir, 'js/planio.js'));

const results = [];
const fail = [];
let ended = false;
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && !ok ? ' ' + JSON.stringify(detail).slice(0, 600) : ''}`);
  if (!ok) fail.push(name);
};
process.on('exit', () => {
  if (!ended) check('the test ran to its end', false, 'it stopped before its last line');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  process.exitCode = fail.length ? 1 : 0;
});
process.on('uncaughtException', error => {
  check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400));
  ended = true;
  process.exit(1);
});
process.on('unhandledRejection', error => {
  check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400));
  ended = true;
  process.exit(1);
});

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function refCrc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function loadZip(overrides = {}) {
  const ctx = {
    DataView,
    Uint8Array,
    Uint32Array,
    TextDecoder,
    TextEncoder,
    Blob,
    Response,
    ReadableStream,
    DecompressionStream,
    Map,
    Math,
    Error,
    Number,
    Array,
    String,
    ...overrides
  };
  ctx.globalThis = ctx;
  ctx.self = ctx;
  vm.runInNewContext(zipSrc, ctx, { filename: 'zip.js' });
  return ctx.LRFZip;
}

function makeZip(specs) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const s of specs) {
    const nameBytes = Buffer.from(s.name, 'utf8');
    const raw = Buffer.from(s.data || Buffer.alloc(0));
    const method = s.method ?? 8;
    const payload = s.payload !== undefined ? Buffer.from(s.payload) : (method === 0 ? raw : zlib.deflateRawSync(raw));
    const crc = (s.crc !== undefined ? s.crc : refCrc32(raw)) >>> 0;
    const compSize = s.compressedSize !== undefined ? s.compressedSize : payload.length;
    const uncompSize = s.size !== undefined ? s.size : raw.length;

    const local = Buffer.alloc(30 + nameBytes.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compSize, 18);
    local.writeUInt32LE(uncompSize, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    nameBytes.copy(local, 30);

    locals.push(local, payload);

    const central = Buffer.alloc(46 + nameBytes.length);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(method, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(compSize, 20);
    central.writeUInt32LE(uncompSize, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    nameBytes.copy(central, 46);
    centrals.push(central);

    offset += local.length + payload.length;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(specs.length, 8);
  eocd.writeUInt16LE(specs.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...locals, cdBuf, eocd]));
}

async function thrown(fn) {
  try {
    await fn();
    return null;
  } catch (error) {
    return String(error && error.message || error);
  }
}

(async () => {
  const Zip = loadZip();

  // 1. Valid stored and deflated entries read back exact bytes
  const storedBytes = Buffer.from('{"gardens":[],"beds":[],"plantings":[]}');
  const deflatedBytes = Buffer.from('hello backup payload '.repeat(200));
  const goodZip = makeZip([
    { name: 'a.json', method: 0, data: storedBytes },
    { name: 'b.txt', method: 8, data: deflatedBytes }
  ]);
  const goodDir = Zip.directory(goodZip);
  const readStored = await Zip.read(goodZip, goodDir.get('a.json'));
  const readDeflated = await Zip.read(goodZip, goodDir.get('b.txt'));
  check('valid stored and deflated entries read back exact bytes',
    Zip.isZip(goodZip)
    && Buffer.from(readStored).equals(storedBytes)
    && Buffer.from(readDeflated).equals(deflatedBytes),
    { storedLen: readStored.length, defLen: readDeflated.length });

  // 2. Stored entry with compressedSize !== size throws
  const mismatchStored = makeZip([{ name: 's.txt', method: 0, data: Buffer.from('abcdef'), size: 3 }]);
  const mismatchErr = await thrown(() => Zip.read(mismatchStored, Zip.directory(mismatchStored).get('s.txt')));
  check('stored entry with compressedSize !== size is refused', mismatchErr !== null, mismatchErr);

  // 3. Stored entry truncated past bytes.length throws
  const truncZip = goodZip.slice(0, goodZip.length - 10);
  const truncErr = await thrown(() => Zip.read(truncZip, { method: 0, compressedSize: 100, size: 100, offset: 0, crc: 0 }));
  check('stored entry truncated past bytes.length is refused', truncErr !== null, truncErr);

  // 4. Stored entry with flipped payload byte (bad CRC-32) throws
  const badStored = makeZip([{ name: 's.txt', method: 0, data: Buffer.from('abcdef') }]);
  const badStoredEntry = Zip.directory(badStored).get('s.txt');
  badStored[30 + 's.txt'.length] ^= 0xff;
  const badStoredErr = await thrown(() => Zip.read(badStored, badStoredEntry));
  check('stored entry with corrupted byte fails CRC-32 check', badStoredErr !== null, badStoredErr);

  // 5. Deflated entry with flipped CRC-32 throws
  const badCrcZip = makeZip([{ name: 'p.json', method: 8, data: Buffer.from('{"ok":1}'), crc: 0xdeadbeef }]);
  const badCrcErr = await thrown(() => Zip.read(badCrcZip, Zip.directory(badCrcZip).get('p.json')));
  check('deflated entry with mismatched CRC-32 is refused', badCrcErr !== null, badCrcErr);

  // 6. Deflated zip bomb claiming small entry.size throws
  const bombBytes = Buffer.alloc(1024 * 1024, 0x41);
  const bombZip = makeZip([{ name: 'bomb.json', method: 8, data: bombBytes, size: 64, crc: refCrc32(bombBytes.subarray(0, 64)) }]);
  const bombErr = await thrown(() => Zip.read(bombZip, Zip.directory(bombZip).get('bomb.json')));
  check('deflated zip bomb inflating past recorded size is refused', bombErr !== null, bombErr);

  // 7. Streaming zip bomb aborts mid-stream without buffering all chunks
  let pulled = 0;
  let cancelled = false;
  class StubStreamBomb {
    constructor() {
      pulled = 0;
      cancelled = false;
      this.writable = new WritableStream();
      this.readable = new ReadableStream({
        pull(controller) {
          if (pulled >= 10) {
            controller.close();
            return;
          }
          pulled++;
          controller.enqueue(new Uint8Array(64 * 1024));
        },
        cancel() {
          cancelled = true;
        }
      });
    }
  }
  const StreamZip = loadZip({ DecompressionStream: StubStreamBomb });
  const streamBombZip = makeZip([{ name: 'stream.json', method: 8, data: Buffer.from('x'), size: 128 * 1024 }]);
  const streamErr = await thrown(() => StreamZip.read(streamBombZip, StreamZip.directory(streamBombZip).get('stream.json')));
  check('streaming zip bomb cancels decompressor as soon as output exceeds entry.size',
    streamErr !== null && cancelled === true && pulled < 10,
    { streamErr, cancelled, pulled });

  // 8. Deflated entry larger than LRFZip.MAX_ENTRY throws immediately without inflating
  let inflateCalls = 0;
  class SpyStream {
    constructor() {
      inflateCalls++;
      return new DecompressionStream('deflate-raw');
    }
  }
  const CapZip = loadZip({ DecompressionStream: SpyStream });
  const hugeEntry = { method: 8, compressedSize: 10, size: 100 * 1024 * 1024, offset: 0, crc: 0 };
  const hugeZip = makeZip([{ name: 'big.json', method: 8, data: Buffer.from('hello') }]);
  const hugeErr = await thrown(() => CapZip.read(hugeZip, hugeEntry));
  check('entry exceeding LRFZip.MAX_ENTRY is refused without starting inflation',
    hugeErr !== null && inflateCalls === 0,
    { hugeErr, inflateCalls, maxEntry: CapZip.MAX_ENTRY });

  // 8b. Truncated deflated entry is refused before starting inflation
  inflateCalls = 0;
  const truncDefZip = makeZip([{ name: 'cut.json', method: 8, data: Buffer.from('hello world '.repeat(20)) }]);
  const truncDefEntry = CapZip.directory(truncDefZip).get('cut.json');
  const shortDefZip = truncDefZip.slice(0, truncDefEntry.offset + 30 + 'cut.json'.length + 2);
  const truncDefErr = await thrown(() => CapZip.read(shortDefZip, truncDefEntry));
  check('truncated deflated entry is refused without starting inflation',
    truncDefErr !== null && inflateCalls === 0,
    { truncDefErr, inflateCalls });

  // 9. Truncated central directory header throws damaged directory error instead of RangeError
  const smallZip = makeZip([{ name: 'a.txt', method: 0, data: Buffer.from('hi') }]);
  const eocdAt = smallZip.length - 22;
  const cdAt = new DataView(smallZip.buffer).getUint32(eocdAt + 16, true);
  // Truncate central directory size/bytes while leaving EOCD claiming 1 entry near EOF
  const truncCd = new Uint8Array(cdAt + 20 + 22);
  truncCd.set(smallZip.subarray(0, cdAt + 20), 0);
  truncCd.set(smallZip.subarray(eocdAt), cdAt + 20);
  let cdErr = null;
  try {
    Zip.directory(truncCd);
  } catch (error) {
    cdErr = error;
  }
  check('truncated central directory throws damaged-directory error instead of RangeError',
    cdErr !== null && !(cdErr instanceof RangeError) && /damaged/i.test(cdErr.message),
    cdErr && { type: cdErr.constructor.name, message: cdErr.message });

  // 10. PlanIO.carry keeps sales and saleItems across full backup restores
  const sampleSales = [{ id: 'quickbooks:101:1', cropId: 'lettuce_head', units: 20 }];
  const sampleItems = [{ id: 'item:lh', sku: 'lh', name: 'Head lettuce', product: 'lettuce_head|head' }];
  const nextPlan = { gardens: [], beds: [], plantings: [], crops: [], varieties: [], settings: { year: 2027 } };
  const prevWithSales = {
    ...nextPlan,
    lrfNext: { crates: true, sales: sampleSales, saleItems: sampleItems }
  };
  const carriedSales = PlanIO.carry(prevWithSales, nextPlan);
  check('PlanIO.carry preserves sales and saleItems from prev.lrfNext',
    JSON.stringify(carriedSales.keep.sales) === JSON.stringify(sampleSales)
    && JSON.stringify(carriedSales.keep.saleItems) === JSON.stringify(sampleItems)
    && carriedSales.keep.crates === true,
    carriedSales.keep);

  // 11. Absent or empty sales/saleItems do not add empty keys, and sample plans still carry nothing
  const prevNoSales = { ...nextPlan, lrfNext: { crates: true } };
  const carriedPlain = PlanIO.carry(prevNoSales, nextPlan);
  const prevEmptySales = { ...nextPlan, lrfNext: { crates: true, sales: [], saleItems: [] } };
  const carriedEmpty = PlanIO.carry(prevEmptySales, nextPlan);
  const samplePrev = { ...nextPlan, lrfNext: { sample: true, sales: sampleSales, saleItems: sampleItems } };
  const carriedSample = PlanIO.carry(samplePrev, nextPlan);
  check('PlanIO.carry omits empty sales keys and sample plans still carry nothing',
    !('sales' in carriedPlain.keep)
    && !('saleItems' in carriedPlain.keep)
    && !('sales' in carriedEmpty.keep)
    && !('saleItems' in carriedEmpty.keep)
    && Object.keys(carriedSample.keep).length === 0,
    { plain: carriedPlain.keep, empty: carriedEmpty.keep, sample: carriedSample.keep });

  // 11b. Where the farm is stays when the plan that comes in says nothing of it, and the incoming plan's own place stands whole
  const place = { lat: 44.4, lon: -72.6, name: 'Up north' }, elsewhere = { lat: 40.1, lon: -80.2 };
  const at = (mine, theirs) => PlanIO.carry({ ...nextPlan, settings: { year: 2026, place: mine } }, { ...nextPlan, settings: { year: 2027, ...theirs } });
  const stays = at(place, {}), moves = at(place, { place: elsewhere }), none = at({ lat: 444, lon: 0 }, {});
  check('PlanIO.carry keeps where the farm is, unless the plan that comes in has a place of its own or the one here is none',
    JSON.stringify(stays.plan.settings) === JSON.stringify({ year: 2027, place }) && stays.notes.includes('where your farm is')
    && JSON.stringify(moves.plan.settings.place) === JSON.stringify(elsewhere) && !moves.notes.length
    && !('place' in none.plan.settings) && !none.notes.length && !('place' in nextPlan.settings),
    { stays: stays.plan.settings, moves: moves.plan.settings, none: none.plan.settings });
  const rings = (mine, theirs) => PlanIO.carry({ ...nextPlan, settings: { year: 2026, phone: mine } }, { ...nextPlan, settings: { year: 2027, ...theirs } });
  const keptPhone = rings('5085550123', {}), ownPhone = rings('5085550123', { phone: '5085550199' }), noPhone = rings('555', {}), newPhone = rings(undefined, { phone: '5085550199' });
  check('PlanIO.carry keeps the farm’s own phone number, whatever the backup says, and takes the backup’s where there is none',
    keptPhone.plan.settings.phone === '5085550123' && keptPhone.notes.includes('your phone number') && ownPhone.plan.settings.phone === '5085550123' && ownPhone.notes.includes('your phone number') && newPhone.plan.settings.phone === '5085550199' && !newPhone.notes.length && !('phone' in noPhone.plan.settings) && !noPhone.notes.length,
    { kept: keptPhone.plan.settings, own: ownPhone.plan.settings, none: noPhone.plan.settings });
  // 11c. So does the order the gardens are walked in at harvest, without the gardens the plan that comes in doesn't have
  const walked = (mine, theirs) => PlanIO.carry({ ...nextPlan, settings: { year: 2026, harvestOrder: mine } }, { ...nextPlan, gardens: [{ id: 'a' }, { id: 'b' }], settings: { year: 2027, ...theirs } });
  const kept = walked(['b', 'gone', 'a'], {}), own = walked(['b', 'a'], { harvestOrder: ['a', 'b'] }), noList = walked('b', {}), noneLeft = walked(['gone'], {});
  check('PlanIO.carry keeps the order walked at harvest for the gardens the plan that comes in has, unless that plan has an order of its own',
    JSON.stringify(kept.plan.settings.harvestOrder) === '["b","a"]' && kept.notes.includes('the order you walk at harvest') && JSON.stringify(own.plan.settings.harvestOrder) === '["a","b"]' && !own.notes.length
    && [noList, noneLeft].every(x => !('harvestOrder' in x.plan.settings) && !x.notes.length), { kept: kept.plan.settings, own: own.plan.settings });

  // 11d. And the yields agreed to for next year, while the plan that comes in is of the season they were agreed in
  const agreed = { year: 2026, set: [{ kind: 'crops', id: 'c', env: 'field', was: 1, to: 2 }] }, answered = settings => PlanIO.carry({ ...nextPlan, settings: { year: 2026, ownYields: agreed } }, { ...nextPlan, settings });
  const stays2 = answered({ year: 2026 }), own2 = answered({ year: 2026, ownYields: { year: 2026, set: [] } }), later = answered({ year: 2027 });
  check('PlanIO.carry keeps the yields agreed to for next year in a plan of the same season, and not in one with an answer of its own or of another year',
    JSON.stringify(stays2.plan.settings.ownYields) === JSON.stringify(agreed) && stays2.notes.length === 1 && own2.plan.settings.ownYields.set.length === 0 && !own2.notes.length && !('ownYields' in later.plan.settings) && !later.notes.length, { stays2: stays2.plan.settings, own2: own2.plan.settings, later: later.plan.settings });

  const settled = { year: 2026, set: [{ key: 'c|lb', beds: 3, out: ['p1'], add: [] }] }, brought = settings => PlanIO.carry({ ...nextPlan, settings: { year: 2026, nextBeds: settled } }, { ...nextPlan, settings });
  const stays3 = brought({ year: 2026 }), own3 = brought({ year: 2026, nextBeds: { year: 2026, set: [] } }), later3 = brought({ year: 2027 });
  check('PlanIO.carry keeps the beds settled for next year in a plan of the same season, and not in one with answers of its own or of another year',
    JSON.stringify(stays3.plan.settings.nextBeds) === JSON.stringify(settled) && stays3.notes.length === 1 && own3.plan.settings.nextBeds.set.length === 0 && !own3.notes.length && !('nextBeds' in later3.plan.settings) && !later3.notes.length, { stays3: stays3.plan.settings, own3: own3.plan.settings, later3: later3.plan.settings });
  // 11e. And how far ahead crops are promised to kitchens, or a backup made before would show every amount the farm holds back
  const promised = (mine, theirs) => PlanIO.carry({ ...nextPlan, settings: { year: 2026, ...mine } }, { ...nextPlan, settings: { year: 2027, ...theirs } }), told = { 'c|lb': 2 };
  const keptTold = promised({ promised: told }, {}), ownTold = promised({ promised: told }, { promised: { 'c|lb': 4 } }), both = promised({ promised: { ...told, 'd|lb': 3 } }, { promised: { 'c|lb': 4 } }), noTold = promised({}, {}), badTold = promised({ promised: 'two' }, {});
  check('PlanIO.carry keeps how far ahead crops are promised, unless the plan that comes in says so itself',
    JSON.stringify(keptTold.plan.settings.promised) === JSON.stringify(told) && keptTold.notes.includes('how far ahead you promise each crop') && JSON.stringify(both.plan.settings.promised) === '{"c|lb":4,"d|lb":3}' && both.notes.length === 1 && ownTold.plan.settings.promised['c|lb'] === 4 && !ownTold.notes.length
    && [noTold, badTold].every(x => !('promised' in x.plan.settings) && !x.notes.length), { kept: keptTold.plan.settings, own: ownTold.plan.settings });

  // 12. Empty local sales: [] do not erase backup sales on restore
  const backupSales = [
    { id: 'quickbooks:201:1', cropId: 'lettuce_head', amount: 15 },
    { id: 'quickbooks:202:1', cropId: 'carrot', amount: 10 }
  ];
  const backupItems = [{ id: 'item:cr', sku: 'cr', name: 'Carrot', product: 'carrot|bunch' }];
  const backupWithSales = {
    ...nextPlan,
    lrfNext: { sales: backupSales, saleItems: backupItems }
  };
  const carriedFromEmpty = PlanIO.carry(prevEmptySales, backupWithSales);
  check('PlanIO.carry keeps backup sales and saleItems when local arrays are empty',
    JSON.stringify(carriedFromEmpty.keep.sales) === JSON.stringify(backupSales)
    && JSON.stringify(carriedFromEmpty.keep.saleItems) === JSON.stringify(backupItems),
    carriedFromEmpty.keep);

  // 13. Local and backup sales/saleItems join by id without losing either side or duplicating shared ids
  const localSales = [
    { id: 's1', cropId: 'lettuce_head', amount: 5 },
    { id: 's2', cropId: 'kale', amount: 8 }
  ];
  const backupMoreSales = [
    { id: 's1', cropId: 'lettuce_head', amount: 12 },
    { id: 's3', cropId: 'carrot', amount: 9 }
  ];
  const localItems = [
    { id: 'i1', name: 'Old item', product: 'lettuce_head|head' },
    { id: 'i2', name: 'Local item', product: 'kale|bunch' }
  ];
  const backupMoreItems = [
    { id: 'i1', name: 'Backup item', product: 'lettuce_head|head' },
    { id: 'i3', name: 'Backup carrot', product: 'carrot|bunch' }
  ];
  const carriedMerged = PlanIO.carry(
    { ...nextPlan, lrfNext: { sales: localSales, saleItems: localItems } },
    { ...nextPlan, lrfNext: { sales: backupMoreSales, saleItems: backupMoreItems } }
  );
  const mergedSaleById = new Map((carriedMerged.keep.sales || []).map(x => [x.id, x]));
  const mergedItemById = new Map((carriedMerged.keep.saleItems || []).map(x => [x.id, x]));
  check('PlanIO.carry merges local and backup sales/saleItems by id without drops or duplicates',
    (carriedMerged.keep.sales || []).length === 3
    && mergedSaleById.get('s1')?.amount === 12
    && mergedSaleById.get('s2')?.amount === 8
    && mergedSaleById.get('s3')?.amount === 9
    && (carriedMerged.keep.saleItems || []).length === 3
    && mergedItemById.get('i1')?.name === 'Backup item'
    && mergedItemById.get('i2')?.name === 'Local item'
    && mergedItemById.get('i3')?.name === 'Backup carrot',
    carriedMerged.keep);

  // 14. Option A (#531): backup with no waterFeed (absent, {}, empty containers, or empty shells) keeps local waterFeed and notes it
  function makeWaterings(prefix, count, startDay = 3) {
    const reports = {};
    for (let i = 0; i < count; i++) {
      const d = new Date(Date.UTC(2027, 3, startDay + i));
      const iso = d.toISOString().slice(0, 10) + 'T12:00:00.000Z';
      const id = `${prefix}-${i + 1}`;
      reports[id] = { id, job: JSON.stringify(['z1', iso]), kind: 'run', gardenId: 'g-house-a', zoneId: 'z1', at: iso, status: 'Completed', elapsed: 15 };
    }
    return { reports };
  }
  const local42 = makeWaterings('loc', 42, 3);
  const backup10 = makeWaterings('bak', 10, 1);
  const prevWithWater = { ...nextPlan, lrfNext: { waterFeed: local42 } };
  const carriedNoWater = PlanIO.carry(prevWithWater, nextPlan);
  const carriedEmptyWaterObj = PlanIO.carry(prevWithWater, nextPlan, { waterFeed: {} });
  const carriedEmptyWaterContainers = PlanIO.carry(prevWithWater, nextPlan, {
    waterFeed: { reports: {}, zones: {}, feedInjectors: [], walks: { 'g-house-a|2027-06-01': { gardenId: 'g-house-a', date: '2027-06-01', problems: {} } }, weeks: { 'g-house-a|2027-W22': { gardenId: 'g-house-a', week: '2027-W22', days: {} } } }
  });
  check('PlanIO.carry keeps local waterFeed and notes count when backup has none or empty book',
    Object.keys((carriedNoWater.keep.waterFeed || {}).reports || {}).length === 42
    && carriedNoWater.replacedWater === null
    && carriedNoWater.notes.some(n => n.includes('42 waterings since Apr 3'))
    && Object.keys((carriedEmptyWaterObj.keep.waterFeed || {}).reports || {}).length === 42
    && carriedEmptyWaterObj.replacedWater === null
    && carriedEmptyWaterObj.notes.some(n => n.includes('42 waterings since Apr 3'))
    && Object.keys((carriedEmptyWaterContainers.keep.waterFeed || {}).reports || {}).length === 42
    && carriedEmptyWaterContainers.replacedWater === null,
    { noNotes: carriedNoWater.notes, emptyObj: Object.keys((carriedEmptyWaterObj.keep.waterFeed || {}).reports || {}).length, emptyShells: Object.keys((carriedEmptyWaterContainers.keep.waterFeed || {}).reports || {}).length });

  // 15. Option A (#531): backup with its own non-empty waterFeed replaces local book (never combined) and reports replacedWater counts
  const carriedReplaceWater = PlanIO.carry(prevWithWater, nextPlan, { waterFeed: backup10 });
  const replacedIds = Object.keys((carriedReplaceWater.keep.waterFeed || {}).reports || {});
  check('PlanIO.carry replaces local waterFeed with backup book without combining and reports what goes',
    replacedIds.length === 10
    && replacedIds.every(id => id.startsWith('bak-'))
    && !carriedReplaceWater.notes.some(n => /water and feed/i.test(n))
    && carriedReplaceWater.replacedWater !== null
    && carriedReplaceWater.replacedWater.waterings === 42
    && carriedReplaceWater.replacedWater.since === 'Apr 3'
    && carriedReplaceWater.replacedWater.summary === '42 waterings since Apr 3',
    { count: replacedIds.length, notes: carriedReplaceWater.notes, replacedWater: carriedReplaceWater.replacedWater });

  // 16. Backup waterFeed loads without warning when local has none; empty both omits waterFeed; sample carries nothing
  const carriedOnlyBackupWater = PlanIO.carry({ ...nextPlan, lrfNext: { waterFeed: {} } }, nextPlan, { waterFeed: backup10 });
  const carriedBothEmptyWater = PlanIO.carry({ ...nextPlan, lrfNext: {} }, nextPlan, { waterFeed: {} });
  const carriedSampleWater = PlanIO.carry({ ...nextPlan, lrfNext: { sample: true, waterFeed: local42 } }, nextPlan);
  check('PlanIO.carry warns only when local waterFeed is replaced and omits empty books',
    Object.keys((carriedOnlyBackupWater.keep.waterFeed || {}).reports || {}).length === 10
    && carriedOnlyBackupWater.replacedWater === null
    && !carriedOnlyBackupWater.notes.some(n => /water and feed/i.test(n))
    && !('waterFeed' in carriedBothEmptyWater.keep)
    && carriedBothEmptyWater.replacedWater === null
    && !('waterFeed' in carriedSampleWater.keep)
    && carriedSampleWater.replacedWater === null,
    { onlyBackup: carriedOnlyBackupWater.replacedWater, bothEmpty: carriedBothEmptyWater.keep, sample: carriedSampleWater.keep });

  // 17. waterFeedSummary ignores voided/cancelled runs, groups same-job reports, and describes non-watering records and setup
  const mixedBook = {
    reports: {
      r0: { id: 'r0', job: 'j0', kind: 'run', at: '2027-04-01T12:00:00.000Z' },
      r1: { id: 'r1', job: 'j1', kind: 'run', at: '2027-04-02T12:00:00.000Z' },
      r2a: { id: 'r2a', job: 'j2', kind: 'run', at: '2027-04-05T12:00:00.000Z' },
      r2b: { id: 'r2b', job: 'j2', kind: 'run', at: '2027-04-05T12:02:00.000Z' },
      r3: { id: 'r3', job: 'j3', kind: 'run', at: '2027-04-09T12:00:00.000Z' },
      m1: { id: 'm1', job: 'mix1', kind: 'refill', at: '2027-04-06T12:00:00.000Z' }
    },
    voids: { r0: true },
    cancelled: { j1: true },
    walks: { 'g-house-a|2027-04-07': { gardenId: 'g-house-a', date: '2027-04-07', plants: { p1: { plantingId: 'p1', plant: 1, headScale: 0, at: '2027-04-07T12:00:00.000Z' } } } },
    labReports: [{ id: 'lab1', date: '2027-04-04' }]
  };
  const mixedSummary = PlanIO.waterFeedSummary(mixedBook);
  const setupOnlySummary = PlanIO.waterFeedSummary({ zones: { z1: { id: 'z1' }, z2: { id: 'z2' } }, tanks: { t1: { id: 't1' } } });
  const emptyBookSummary = PlanIO.waterFeedSummary({ reports: {}, walks: { 'g|2027-04-07': { gardenId: 'g', date: '2027-04-07', problems: {} } } });
  const reconciledBook = {
    labReports: [{ id: 'rep-1', gardenId: 'g-house-a', bedIds: [], sampleName: 'House A', labNumber: 'UMass #L-408', date: '2027-04-08', solubleSalts: 1.4, ph: 7.2 }],
    labs: {
      l1: { id: 'l1', gardenId: 'g-house-a', kind: 'Soil', date: '2027-04-08', source: 'UMass #L-408', method: 'SME', analyte: 'pH', value: '7.2', unit: 'pH', beds: [] },
      l2: { id: 'l2', gardenId: 'g-house-a', kind: 'Soil', date: '2027-04-08', source: 'UMass #L-408', method: 'Modified Morgan', analyte: 'Potassium', value: '210', unit: 'ppm', beds: [] },
    },
  };
  const reconciledSummary = PlanIO.waterFeedSummary(reconciledBook);
  check('PlanIO.waterFeedSummary excludes voided/cancelled runs, deduplicates jobs, reconciles lab tests, and summarizes setup-only books',
    mixedSummary !== null
    && mixedSummary.waterings === 2
    && mixedSummary.since === 'Apr 5'
    && mixedSummary.summary.includes('2 waterings since Apr 5')
    && mixedSummary.summary.includes('1 tank refill')
    && mixedSummary.summary.includes('1 farm walk')
    && mixedSummary.summary.includes('1 lab report')
    && reconciledSummary !== null
    && reconciledSummary.summary === '1 lab report'
    && setupOnlySummary !== null
    && setupOnlySummary.waterings === 0
    && setupOnlySummary.summary === '2 water zones, 1 feed tank'
    && emptyBookSummary === null,
    { mixedSummary, reconciledSummary, setupOnlySummary, emptyBookSummary });

  // 18. PlanIO.carry applies the existing sales/saleItems rule when backup records arrive via incomingKeep
  const carriedSalesKeep = PlanIO.carry(
    { ...nextPlan, lrfNext: { sales: localSales, saleItems: localItems } },
    nextPlan,
    { sales: backupMoreSales, saleItems: backupMoreItems }
  );
  const keepSaleById = new Map((carriedSalesKeep.keep.sales || []).map(x => [x.id, x]));
  const keepItemById = new Map((carriedSalesKeep.keep.saleItems || []).map(x => [x.id, x]));
  const carriedSalesEmptyIncoming = PlanIO.carry(
    { ...nextPlan, lrfNext: { sales: localSales, saleItems: localItems } },
    nextPlan,
    { sales: [], saleItems: [] }
  );
  check('PlanIO.carry merges sales and saleItems passed through incomingKeep and keeps local when incoming is empty',
    (carriedSalesKeep.keep.sales || []).length === 3
    && keepSaleById.get('s1')?.amount === 12
    && keepSaleById.get('s2')?.amount === 8
    && keepSaleById.get('s3')?.amount === 9
    && (carriedSalesKeep.keep.saleItems || []).length === 3
    && keepItemById.get('i1')?.name === 'Backup item'
    && keepItemById.get('i2')?.name === 'Local item'
    && keepItemById.get('i3')?.name === 'Backup carrot'
    && (carriedSalesEmptyIncoming.keep.sales || []).length === 2
    && (carriedSalesEmptyIncoming.keep.saleItems || []).length === 2,
    { merged: carriedSalesKeep.keep, emptyIncoming: carriedSalesEmptyIncoming.keep });

  ended = true;
})();
