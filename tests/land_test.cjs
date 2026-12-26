'use strict';
/* The heights of the farm's own land (js/land.js), with no browser and no network: the survey here is made up, written in the
 * survey's own form, a slope whose height is known at every point.
 *   1. a place in one file, and one where four files meet: every height is the slope's own, and only the tiles round it are asked for
 *   2. sea and places outside the survey; a survey that can't be reached is asked again and nothing is kept
 *   3. what is kept comes back; a farm moved or taken away drops it; two that ask at once read once
 * The farm's place in the plan: plan_guard_test.cjs, merge_test.cjs, shape_check.py.
 * usage: node land_test.cjs <app-dir>
 */
const path = require('path'), Land = require(path.resolve(process.argv[2], 'js/land.js'));
const results = [], fail = [];
const check = async (name, run) => {
  let ok = false, detail;
  try { [ok, detail] = [].concat(await run()); } catch (e) { detail = String(e && e.stack || e).split('\n').slice(0, 3).join(' | '); }
  results.push(`${ok === true ? 'ok  ' : 'FAIL'} ${name}${ok === true || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
  if (ok !== true) fail.push(name);
};

// ── a made-up survey: files of one degree with 6 pixels over the edge, as the real ones have, 64-pixel tiles ──
const SIDE = 64, WIDE = 1812, PX = 1 / 1800, OVER = 6;
const slope = (lat, lon) => 300 + (lat - 44) * 900 + (lon + 73) * 700;        // meters: a plane, so a reading between pixels is exact
/** TIFF's LZW with no string ever reused: a clear code before the table's codes grow, which any reader must follow. */
const plainLzw = bytes => {
  const out = []; let held = 0, bits = 0;
  const put = code => { held = held << 9 | code; bits += 9; while (bits >= 8) { bits -= 8; out.push(held >> bits & 255); held &= (1 << bits) - 1; } };
  bytes.forEach((b, i) => { if (i % 200 === 0) put(256); put(b); });
  put(257); if (bits) out.push(held << (8 - bits) & 255);
  return Uint8Array.from(out);
};
/** The same with strings reused, codes of 9 to 12 bits. */
const lzw = bytes => {
  const out = []; let held = 0, bits = 0, width = 9, table = new Map(), next = 258, was = '';
  const put = code => { for (let b = width - 1; b >= 0; b--) { held = held << 1 | code >> b & 1; if (++bits === 8) { out.push(held); held = bits = 0; } } };
  const code = s => (s.length === 1 ? s.charCodeAt(0) : table.get(s));
  put(256);
  for (const b of bytes) {
    const s = was + String.fromCharCode(b);
    if (s.length === 1 || table.has(s)) { was = s; continue; }
    put(code(was)); table.set(s, next++);
    if (next === 4095) { put(256); table = new Map(); next = 258; width = 9; } else if (next + 1 > 1 << width) width++;
    was = String.fromCharCode(b);
  }
  put(code(was)); put(257); if (bits) out.push(held << (8 - bits) & 255);
  return Uint8Array.from(out);
};
function tileOf(north, west, tx, ty, pack, at) {
  const raw = new Uint8Array(SIDE * SIDE * 4), four = new DataView(new ArrayBuffer(4));
  for (let y = 0; y < SIDE; y++) {
    const row = y * SIDE * 4;
    for (let x = 0; x < SIDE; x++) {
      four.setFloat32(0, at(north - (ty * SIDE + y + 0.5) * PX, west + (tx * SIDE + x + 0.5) * PX));
      for (let b = 0; b < 4; b++) raw[row + b * SIDE + x] = four.getUint8(b);
    }
    for (let k = SIDE * 4 - 1; k > 0; k--) raw[row + k] -= raw[row + k - 1];
  }
  return pack(raw);
}
/** The storage: `has` names the files it holds. Counts what is asked of it. */
function survey({ has = () => true, at = slope, pack = lzw } = {}) {
  const heads = new Map(), across = Math.ceil(WIDE / SIDE), ROOM = 40000, asked = [];
  const get = async (address, from, to) => {
    const [, n, w] = /\/n(\d\d)w(\d{3})\/USGS_13_n\1w\2\.tif$/.exec(address);
    asked.push([`n${n}w${w}`, from, to]);
    if (!has(`n${n}w${w}`)) return null;
    const north = +n + OVER * PX, west = -w - OVER * PX;
    if (from > 0) { const t = from / ROOM - 1; return tileOf(north, west, t % across, Math.floor(t / across), pack, at).slice(0, to - from).buffer; }
    if (!heads.has(address)) {
      const v = new DataView(new ArrayBuffer(ROOM)), count = across * across, tags = [[256, 3, 1, WIDE], [257, 3, 1, WIDE], [258, 3, 1, 32], [259, 3, 1, 5], [317, 3, 1, 3], [322, 3, 1, SIDE], [323, 3, 1, SIDE],
        [324, 4, count, 1000], [325, 4, count, 1000 + count * 4], [339, 3, 1, 3], [33550, 12, 3, 400], [33922, 12, 6, 440]];
      v.setUint16(0, 0x4949); v.setUint16(2, 42, true); v.setUint32(4, 8, true); v.setUint16(8, tags.length, true);
      tags.forEach(([tag, type, n0, value], i) => { const e = 10 + i * 12; v.setUint16(e, tag, true); v.setUint16(e + 2, type, true); v.setUint32(e + 4, n0, true); if (type === 3) v.setUint16(e + 8, value, true); else v.setUint32(e + 8, value, true); });
      [PX, PX, 0].forEach((x, i) => v.setFloat64(400 + i * 8, x, true)); [0, 0, 0, west, north, 0].forEach((x, i) => v.setFloat64(440 + i * 8, x, true));
      for (let t = 0; t < count; t++) { v.setUint32(1000 + t * 4, (t + 1) * ROOM, true); v.setUint32(1000 + (count + t) * 4, ROOM - 1, true); }
      heads.set(address, v.buffer);
    }
    return heads.get(address).slice(from, to);
  };
  return { get, asked };
}
/** Where a point of the grid lies, worked out here on its own: the length of a degree on the WGS84 ellipsoid. */
const whereIs = (g, i) => {
  const e2 = 0.00669437999, a = 6378137, p = g.lat * Math.PI / 180, s = 1 - e2 * Math.sin(p) ** 2, c = i % g.cols, r = Math.floor(i / g.cols);
  return [g.lat - (r - (g.rows - 1) / 2) * g.step / (a * (1 - e2) / s ** 1.5 * Math.PI / 180), g.lon + (c - (g.cols - 1) / 2) * g.step / (a * Math.cos(p) / Math.sqrt(s) * Math.PI / 180)];
};
const worst = (g, at = slope) => g.m.reduce((most, v, i) => Math.max(most, Math.abs(v - at(...whereIs(g, i)))), 0);
const store = () => { const held = new Map(); return { held, loadBlob: async n => held.get(n) ?? null, saveBlob: async (n, t) => { held.set(n, t); return true; }, clearBlob: async n => { held.delete(n); } }; };
const HERE = { lat: 44.4, lon: -72.6 }, CORNER = { lat: 44.0003, lon: -73.0004 };

(async () => {
  for (const [name, pack] of [['each byte written out', plainLzw], ['strings used again', lzw]]) await check(`a place inside one file, ${name}: 2,590 by 1,690 m round the farm, every height the slope's own, a few tiles read`, async () => {
    const s = survey({ pack }), g = await Land.read(HERE, s.get);
    return [g.cols === 260 && g.rows === 170 && g.step === 10 && worst(g) < 0.05 && new Set(s.asked.map(a => a[0])).size === 1 && s.asked.length <= 5, [worst(g), s.asked]];
  });
  await check('a place where four files meet: all four are read, and no seam or gap shows', async () => {
    const s = survey(), g = await Land.read(CORNER, s.get);
    return [worst(g) < 0.05 && new Set(s.asked.map(a => a[0])).size === 4, [worst(g), Land.filesOf(CORNER)]];
  });
  await check('open sea in part: those points have no height, the rest do; all sea, or a farm outside the survey: no land, and no fault', async () => {
    const shore = (lat, lon) => (lon > -72.6 ? -999999 : slope(lat, lon)), g = await Land.read(HERE, survey({ at: shore }).get), east = [...g.m].filter((_, i) => i % 260 > 131), west = [...g.m].filter((_, i) => i % 260 < 128);
    const away = survey();
    return [east.every(Number.isNaN) && west.every(v => v > 0) && await Land.read(HERE, survey({ at: () => -999999 }).get) === null && await Land.read(HERE, survey({ has: () => false }).get) === null && await Land.read({ lat: 52.5, lon: 13.4 }, away.get) === null && !away.asked.length, away.asked];
  });
  await check('the survey can\'t be reached: it says so, nothing is kept, and the next ask reads it', async () => {
    const st = store(), s = survey(); let said = '';
    try { await Land.of(HERE, st, async () => { throw new Error('no connection'); }); } catch (e) { said = e.message; }
    const empty = !st.held.size, g = await Land.of(HERE, st, s.get);
    return [said === 'no connection' && empty && worst(g) < 0.05 && st.held.size === 1, said];
  });
  await check('read once: a second ask, and two at the same time, take what is there, within a centimeter; a place with no survey is remembered too', async () => {
    const st = store(), s = survey(), [a, b] = await Promise.all([Land.of(HERE, st, s.get), Land.of(HERE, st, s.get)]), n = s.asked.length, again = await Land.of(HERE, st, s.get);
    const sea = store(), none = survey({ has: () => false });
    await Land.of(HERE, sea, none.get); const once = none.asked.length;
    return [a === b && s.asked.length === n && n <= 5 && again !== a && again.m.every((v, i) => Math.abs(v - a.m[i]) < 0.01) && await Land.of(HERE, sea, none.get) === null && none.asked.length === once, [n, s.asked.length]];
  });
  await check('the farm moved: the new land is read and the old one is gone; its place taken away: nothing is kept', async () => {
    const st = store(), s = survey(), there = { lat: 44.6, lon: -72.3 };
    await Land.of(HERE, st, s.get); const g = await Land.of(there, st, s.get), held = Land.unpack(st.held.get('land'), there);
    await Land.of(null, st, s.get);
    return [worst(g) < 0.05 && held.grid.lat === 44.6 && Land.unpack(JSON.stringify({ v: 1 }), HERE) === null && !st.held.size, [...st.held.keys()]];
  });
  await check('moved while the first place is still being read: the last place given is the one kept', async () => {
    const st = store(), s = survey(), slow = async (...a) => { await new Promise(r => setTimeout(r, 30)); return s.get(...a); }, there = { lat: 44.6, lon: -72.3 };
    const first = Land.of(HERE, st, slow); await Land.of(there, st, s.get); await first;
    return [!!Land.unpack(st.held.get('land'), there), JSON.parse(st.held.get('land')).lat];
  });
  await check('what is kept is spoiled, or the browser keeps nothing: the land is read again', async () => {
    const st = store(), s = survey(), none = { loadBlob: async () => { throw new Error('no database'); }, saveBlob: async () => { throw new Error('no database'); }, clearBlob: async () => { throw new Error('no database'); } };
    st.held.set('land', '{"v":1,"lat":44.4,"lon":-72.6,"cols":260,"rows":170,"m":"short"}');
    return [worst(await Land.of(HERE, st, s.get)) < 0.05 && worst(await Land.of(HERE, none, s.get)) < 0.05 && await Land.of(null, none) === null, s.asked.length];
  });
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  process.exitCode = fail.length ? 1 : 0;
})();
