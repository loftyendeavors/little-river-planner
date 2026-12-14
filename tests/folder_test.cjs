'use strict';
// The plan folder in Node (js/folder.js): same-second writes and concurrent/forced save queueing.
// usage: node folder_test.cjs <app-dir>
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const appDir = process.argv[2] || path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(appDir, 'js/folder.js'), 'utf8');
const results = [], fail = [];
let ended = false;
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail !== undefined && (!ok || process.env.VERBOSE) ? ' ' + JSON.stringify(detail).slice(0, 900) : ''}`); if (!ok) fail.push(name); };
process.on('exit', () => {
  if (!ended) check('the test ran to its end', false, 'it stopped before its last line');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  process.exitCode = fail.length ? 1 : 0;
});
process.on('uncaughtException', error => { check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400)); ended = true; process.exit(1); });
process.on('unhandledRejection', error => { check('the test ran to its end', false, String(error && error.stack || error).slice(0, 400)); ended = true; process.exit(1); });

const settle = async () => { for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); };

function fakeEnv() {
  const storageMap = new Map();
  let now = 1000000;
  let holdWrite = null;
  let holdRead = null;
  let writeGate = null;
  let readGate = null;

  function makeDir(name) {
    const entries = new Map();
    const dir = {
      kind: 'directory',
      name,
      async getFileHandle(fileName, opts = {}) {
        const hit = entries.get(fileName);
        if (hit && hit.kind === 'directory') throw Object.assign(new Error('Type mismatch'), { name: 'TypeMismatchError' });
        if (hit) return hit;
        if (!opts.create) throw Object.assign(new Error('Not found'), { name: 'NotFoundError' });
        const state = { text: '', bytes: new Uint8Array(0), modified: now };
        const fileHandle = {
          kind: 'file',
          name: fileName,
          async getFile() {
            if (holdRead && fileName === 'little-river-plan.json') {
              const p = readGate;
              holdRead = false;
              await p;
            }
            return {
              lastModified: state.modified,
              size: state.bytes.length,
              async text() { return state.text; },
              async arrayBuffer() { return state.bytes.buffer.slice(state.bytes.byteOffset, state.bytes.byteOffset + state.bytes.byteLength); }
            };
          },
          async createWritable() {
            let buf = '';
            let raw = new Uint8Array(0);
            return {
              async write(data) {
                if (typeof data === 'string') { buf = data; raw = Buffer.from(data, 'utf8'); }
                else { raw = new Uint8Array(data); buf = Buffer.from(raw).toString('utf8'); }
              },
              async close() {
                if (holdWrite && fileName === 'little-river-plan.json') {
                  const p = writeGate;
                  holdWrite = false;
                  await p;
                }
                state.text = buf;
                state.bytes = raw;
                state.modified = now;
              }
            };
          },
          _set(data, mtime = now) {
            state.text = typeof data === 'string' ? data : Buffer.from(data).toString('utf8');
            state.bytes = typeof data === 'string' ? Buffer.from(data, 'utf8') : new Uint8Array(data);
            state.modified = mtime;
          },
          _get() { return { text: state.text, modified: state.modified }; }
        };
        entries.set(fileName, fileHandle);
        return fileHandle;
      },
      async getDirectoryHandle(subName, opts = {}) {
        const hit = entries.get(subName);
        if (hit && hit.kind === 'file') throw Object.assign(new Error('Type mismatch'), { name: 'TypeMismatchError' });
        if (hit) return hit;
        if (!opts.create) throw Object.assign(new Error('Not found'), { name: 'NotFoundError' });
        const sub = makeDir(subName);
        entries.set(subName, sub);
        return sub;
      },
      async *entries() { for (const pair of entries.entries()) yield pair; },
      async removeEntry(entryName) { entries.delete(entryName); }
    };
    return dir;
  }

  const box = {
    self: null,
    top: null,
    showDirectoryPicker: async () => makeDir('Picked'),
    localStorage: {
      getItem: k => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: k => storageMap.delete(k)
    }
  };
  box.self = box;
  box.top = box;
  box.window = box;
  vm.runInNewContext(SRC, box, { filename: 'folder.js' });

  return {
    Folder: box.LRFFolder,
    storageMap,
    makeDir,
    setClock: ms => { now = ms; },
    pauseNextPlanWrite() {
      let release;
      writeGate = new Promise(resolve => { release = resolve; });
      holdWrite = true;
      return async () => { release(); await settle(); };
    },
    pauseNextPlanRead() {
      let release;
      readGate = new Promise(resolve => { release = resolve; });
      holdRead = true;
      return async () => { release(); await settle(); };
    }
  };
}

const doc = (savedAt, device, note) => JSON.stringify({
  plantings: [], beds: [], gardens: [], settings: { note },
  ...(savedAt ? { lrfNextKeep: { v: 1, savedAt, device, keep: {} } } : {})
});

(async () => {
  // ── 1. normal save ──
  const env = fakeEnv();
  const dir = env.makeDir('Farm plan');
  env.setClock(1000000);
  await env.Folder.use(dir, { keep: false });
  const t1 = '2027-05-01T12:00:00.000Z';
  const r1 = await env.Folder.save(async () => ({ text: doc(t1, env.Folder.device(), 'first'), savedAt: t1 }));
  check('normal save writes the plan and updates savedAt without conflict', r1.saved === true && r1.savedAt === t1 && env.Folder.info().savedAt === t1 && env.Folder.info().conflict === null, r1);

  // ── 2. same-second external overwrite ──
  const fh = await dir.getFileHandle('little-river-plan.json');
  const tExt = '2027-05-01T12:00:00.500Z';
  const extText = doc(tExt, 'other-computer', 'from other');
  fh._set(extText, 1000000);
  const t2 = '2027-05-01T12:00:00.900Z';
  const r2 = await env.Folder.save(async () => ({ text: doc(t2, env.Folder.device(), 'overwrite'), savedAt: t2 }));
  check('a file changed within the same second triggers a conflict instead of being overwritten',
    r2.skipped === 'conflict' && !!env.Folder.info().conflict && fh._get().text === extText,
    { r2, conflict: env.Folder.info().conflict, text: fh._get().text });

  // ── 3. touched file with identical contents is still ours ──
  fh._set(extText, 1000000);
  await env.Folder.accept();
  env.setClock(2000000);
  fh._set(extText, 1500000);
  const t3 = '2027-05-01T12:01:00.000Z';
  const r3 = await env.Folder.save(async () => ({ text: doc(t3, env.Folder.device(), 'same touch'), savedAt: t3 }));
  check('a touched file with identical contents is still ours', r3.saved === true && env.Folder.info().conflict === null, r3);

  // ── 4. unstamped accepted file replaced in the same second ──
  const uDir = env.makeDir('Unstamped');
  env.setClock(3000000);
  const uFh = await uDir.getFileHandle('little-river-plan.json', { create: true });
  const uText1 = doc(null, null, 'plain one');
  uFh._set(uText1, 3000000);
  await env.Folder.use(uDir, { keep: false });
  await env.Folder.accept();
  const uText2 = doc(null, null, 'plain two from elsewhere');
  uFh._set(uText2, 3000000);
  const r4 = await env.Folder.save(async () => ({ text: doc('2027-05-01T12:02:00.000Z', env.Folder.device(), 'mine'), savedAt: '2027-05-01T12:02:00.000Z' }));
  check('an unstamped file replaced in the same second triggers a conflict',
    r4.skipped === 'conflict' && !!env.Folder.info().conflict && uFh._get().text === uText2,
    { r4, conflict: env.Folder.info().conflict });

  // ── 5. queued force: true preserved behind non-force save and awaits real write ──
  const qEnv = fakeEnv();
  const qDir = qEnv.makeDir('Queued');
  qEnv.setClock(4000000);
  await qEnv.Folder.use(qDir, { keep: false });
  const q1 = '2027-05-01T12:03:00.000Z';
  await qEnv.Folder.save(async () => ({ text: doc(q1, qEnv.Folder.device(), 'initial'), savedAt: q1 }));
  const qFh = await qDir.getFileHandle('little-river-plan.json');
  qFh._set(doc('2027-05-01T12:03:02.000Z', 'other-device', 'external'), 4000005);
  const release = qEnv.pauseNextPlanRead();
  const qFirst = '2027-05-01T12:03:01.000Z';
  const pFirst = qEnv.Folder.save(async () => ({ text: doc(qFirst, qEnv.Folder.device(), 'first-in-flight'), savedAt: qFirst }));
  await settle();
  const qForceTime = '2027-05-01T12:03:03.000Z';
  const pForce = qEnv.Folder.save(async () => ({ text: doc(qForceTime, qEnv.Folder.device(), 'forced'), savedAt: qForceTime }), { force: true });
  const qAutoTime = '2027-05-01T12:03:04.000Z';
  const pAuto = qEnv.Folder.save(async () => ({ text: doc(qAutoTime, qEnv.Folder.device(), 'latest-auto'), savedAt: qAutoTime }), {});
  let settledEarly = false;
  pAuto.then(() => { settledEarly = true; });
  await settle();
  const notImmediate = !settledEarly;
  await release();
  const [resFirst, resForce, resAuto] = await Promise.all([pFirst, pForce, pAuto]);
  const finalDoc = JSON.parse(qFh._get().text);
  check('a non-force save queued behind a forced overwrite keeps force',
    resFirst.skipped === 'conflict' && resForce.saved === true && resAuto.saved === true && qEnv.Folder.info().conflict === null && finalDoc.settings.note === 'latest-auto',
    { resFirst, resForce, resAuto, conflict: qEnv.Folder.info().conflict, note: finalDoc.settings.note });
  check('a queued folder save waits for its write', notImmediate && resAuto.savedAt === qAutoTime, { notImmediate, resAuto });

  // ── 6. forget mid-save drops queued waiter cleanly ──
  const fEnv = fakeEnv();
  const fDir = fEnv.makeDir('Forgotten');
  await fEnv.Folder.use(fDir, { keep: false });
  const fRelease = fEnv.pauseNextPlanWrite();
  const pSaving = fEnv.Folder.save(async () => ({ text: doc('2027-05-01T12:04:00.000Z', fEnv.Folder.device(), 's1'), savedAt: '2027-05-01T12:04:00.000Z' }));
  await settle();
  const pQueued = fEnv.Folder.save(async () => ({ text: doc('2027-05-01T12:04:01.000Z', fEnv.Folder.device(), 's2'), savedAt: '2027-05-01T12:04:01.000Z' }));
  await fEnv.Folder.forget();
  await fRelease();
  const [rSaving, rQueued] = await Promise.all([pSaving, pQueued]);
  check('forgetting the folder mid-save resolves queued callers safely and clears state',
    rQueued.skipped === 'no folder' && rSaving.skipped === 'no folder' && fEnv.Folder.info().connected === false && fEnv.storageMap.get('lrf-next:folder-wrote') === undefined,
    { rSaving, rQueued, info: fEnv.Folder.info(), wrote: fEnv.storageMap.get('lrf-next:folder-wrote') });

  ended = true;
})();
