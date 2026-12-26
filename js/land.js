/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The heights of the farm's own land, for the land behind the Map.
 *
 * Where they come from: the government's free survey, USGS 3DEP at 1/3 arc-second (about 10 m), public domain. Its files stand in
 * public storage, one for each square degree, and are read straight from the page: the head of a file, then only the one to four
 * tiles round the farm (about a megabyte). Nothing is sent but the names of those tiles.
 *
 * What is kept: the plan keeps the farm's place alone (settings.place, js/planshape.js place()). The heights follow from it, so each
 * device reads them once and keeps them beside the plan (js/store.js, blob "land"). They are in no backup, no sync and no chef's page,
 * and a restored plan reads them again.
 *
 * A grid { lat, lon, cols, rows, step, m }: `m` holds the heights in meters, row by row from the north-west corner, `step` meters
 * apart, the farm in the middle. NaN where the survey has nothing (open sea, across a border).
 */
(function (root) {
  'use strict';

  const COLS = 260, ROWS = 170, STEP = 10;                                    // 2,600 by 1,700 m: the Map's Wider view, with room to spare
  const FROM = 'https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current/';
  const NOTHING = 65535;
  const RAD = Math.PI / 180;

  /** Degrees to a meter, north and east, at a latitude. */
  const perMeter = lat => ({ north: 1 / (111132.95 - 559.85 * Math.cos(2 * lat * RAD)), east: 1 / (111412.84 * Math.cos(lat * RAD) - 93.5 * Math.cos(3 * lat * RAD)) });
  /** The corners of the grid round a place, from its outermost points. */
  function boxOf({ lat, lon }) {
    const d = perMeter(lat), high = (ROWS - 1) / 2 * STEP * d.north, wide = (COLS - 1) / 2 * STEP * d.east;
    return { north: lat + high, south: lat - high, west: lon - wide, east: lon + wide };
  }
  /** The survey's files a place needs, each named by its north-west corner. The survey covers the west and the north half alone. */
  function filesOf(place) {
    const box = boxOf(place), out = [];
    for (let n = Math.ceil(box.north); n > box.south; n--) for (let w = Math.floor(box.west); w < box.east; w++) {
      if (n > 0 && w < 0) out.push(`n${String(n).padStart(2, '0')}w${String(-w).padStart(3, '0')}`);
    }
    return out;
  }

  // ── one file of the survey: a GeoTIFF of 512-pixel tiles, one 32-bit number a pixel ──
  /** TIFF's LZW: codes of 9 to 12 bits, the first bit first, each width left one code early. */
  function unLzw(bytes, size) {
    const out = new Uint8Array(size), from = new Uint32Array(4097), long = new Uint16Array(4097);   // an entry is a stretch of what is already written
    let at = 0, bits = 0, held = 0, i = 0, width = 9, next = 258, last = -1, lastAt = 0;
    while (at < size) {
      while (bits < width) {
        if (i >= bytes.length) throw new Error('A piece of the survey ends early.');
        held = (held << 8 | bytes[i++]) & 0xffffff;
        bits += 8;
      }
      const code = held >> (bits - width) & (1 << width) - 1;
      bits -= width;
      if (code === 257) break;
      if (code === 256) {
        width = 9;
        next = 258;
        last = -1;
        continue;
      }
      const start = at;
      if (code < 256) out[at++] = code;
      else if (last < 0 || code > next || code === next && next > 4095) throw new Error('A piece of the survey can’t be read.');
      else {
        const [f, n] = code === next ? [lastAt, start - lastAt + 1] : [from[code], long[code]];
        for (let k = 0; k < n && at < size; k++) out[at++] = out[f + k];
      }
      if (last >= 0 && next < 4096) {
        from[next] = lastAt;
        long[next++] = start - lastAt + 1;
      }
      if (next + 1 >= 1 << width && width < 12) width++;
      last = code;
      lastAt = start;
    }
    if (at < size) throw new Error('A piece of the survey ends early.');
    return out;
  }
  /** One tile's heights: its rows were taken apart byte by byte, and each byte written as the step from the one before (predictor 3). */
  function heightsOf(bytes, side) {
    const raw = unLzw(bytes, side * side * 4), out = new Float32Array(side * side), four = new DataView(new ArrayBuffer(4));
    for (let y = 0; y < side; y++) {
      const row = y * side * 4;
      for (let k = 1; k < side * 4; k++) raw[row + k] += raw[row + k - 1];
      for (let x = 0; x < side; x++) {
        for (let b = 0; b < 4; b++) four.setUint8(b, raw[row + b * side + x]);
        out[y * side + x] = four.getFloat32(0);
      }
    }
    return out;
  }
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8, 16: 8 };
  /** A file's head: how large it is, where it lies, and where its tiles are. `read(from, to)` gives its bytes, the last one left out. */
  async function headOf(read) {
    let had = new DataView(await read(0, 65536));
    if (had.getUint16(0) !== 0x4949 || had.getUint16(2, true) !== 42) throw new Error('A file of the survey has another form.');
    const ifd = had.getUint32(4, true), n = had.getUint16(ifd, true), tags = new Map();
    for (let i = 0; i < n; i++) {
      const e = ifd + 2 + i * 12, type = had.getUint16(e + 2, true), count = had.getUint32(e + 4, true), size = (SIZE[type] || 1) * count;
      tags.set(had.getUint16(e, true), { type, count, at: size <= 4 ? e + 8 : had.getUint32(e + 8, true), size });
    }
    const values = async tag => {
      const t = tags.get(tag);
      if (!t) return [];
      if (t.at + t.size > had.byteLength) had = new DataView(await read(0, t.at + t.size));
      return Array.from({ length: t.count }, (_, k) => (t.type === 12 ? had.getFloat64(t.at + k * 8, true) : t.type === 3 ? had.getUint16(t.at + k * 2, true) : had.getUint32(t.at + k * 4, true)));
    };
    const [[wide], [high], [bits], [packing], [predictor], [side], [tall], [kind]] = await Promise.all([256, 257, 258, 259, 317, 322, 323, 339].map(values));
    if (bits !== 32 || kind !== 3 || packing !== 5 || predictor !== 3 || side !== tall) throw new Error('A file of the survey has another form.');
    const scale = await values(33550), tie = await values(33922), starts = await values(324), sizes = await values(325);
    if (scale.length < 2 || tie.length < 6 || !starts.length || starts.length !== sizes.length) throw new Error('A file of the survey has another form.');
    return { wide, high, side, across: Math.ceil(wide / side), dx: scale[0], dy: scale[1], west: tie[3] - tie[0] * scale[0], north: tie[4] + tie[1] * scale[1], starts, sizes };
  }

  /**
   * Read the grid round a place. `get(address, from, to)` gives the bytes of a file, or null where there is no such file.
   * @returns the grid, or null where the survey has nothing. Throws where it can't be reached or read: worth asking again.
   */
  async function read(place, get = fetchPart) {
    const { lat, lon } = place, d = perMeter(lat), m = new Float32Array(COLS * ROWS).fill(NaN);
    for (const name of filesOf(place)) {
      const address = `${FROM}${name}/USGS_13_${name}.tif`, first = await get(address, 0, 65536);
      if (!first) continue;
      const f = await headOf((from, to) => (to <= 65536 ? first : get(address, from, to))), tiles = new Map();
      const pixel = (x, y) => {
        const t = tiles.get(Math.floor(y / f.side) * f.across + Math.floor(x / f.side));
        const v = t ? t[(y % f.side) * f.side + x % f.side] : NaN;
        return v > -1000 && v < 10000 ? v : NaN;                              // the survey writes -999999 where it has nothing
      };
      // every point of the grid this file holds: where it falls between four pixels, counted from their middles
      const spots = [];
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const i = r * COLS + c;
        if (!Number.isNaN(m[i])) continue;                                    // the files overlap by a few pixels: the first one says it
        const x = (lon + (c - (COLS - 1) / 2) * STEP * d.east - f.west) / f.dx - 0.5, y = (f.north - lat + (r - (ROWS - 1) / 2) * STEP * d.north) / f.dy - 0.5;
        if (x >= 0 && y >= 0 && x < f.wide - 1 && y < f.high - 1) spots.push([i, Math.floor(x), Math.floor(y), x % 1, y % 1]);
      }
      const need = new Set(spots.flatMap(([, x, y]) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].map(([a, b]) => Math.floor(b / f.side) * f.across + Math.floor(a / f.side))));
      await Promise.all([...need].map(async t => {
        if (!f.sizes[t]) return;                                              // a tile with nothing in it is not written
        const bytes = await get(address, f.starts[t], f.starts[t] + f.sizes[t]);
        if (!bytes) throw new Error('A piece of the survey is missing.');
        tiles.set(t, heightsOf(new Uint8Array(bytes), f.side));
      }));
      for (const [i, x, y, u, v] of spots) m[i] = (pixel(x, y) * (1 - u) + pixel(x + 1, y) * u) * (1 - v) + (pixel(x, y + 1) * (1 - u) + pixel(x + 1, y + 1) * u) * v;
    }
    return m.some(v => !Number.isNaN(v)) ? { lat, lon, cols: COLS, rows: ROWS, step: STEP, m } : null;
  }
  async function fetchPart(address, from, to) {
    const answer = await root.fetch(address, { headers: { range: `bytes=${from}-${to - 1}` }, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (answer.status === 404 || answer.status === 403) return null;          // the storage's answer for a file it does not hold
    if (answer.status !== 206) throw new Error('The survey could not be reached.');
    return answer.arrayBuffer();
  }

  // ── as it is kept: one short text, 2 bytes a height ──
  /** The place a kept grid was read for, or "none" for a place the survey does not cover. */
  function pack(place, grid) {
    const head = { v: 1, lat: place.lat, lon: place.lon };
    if (!grid) return JSON.stringify({ ...head, none: true });
    let low = Infinity, high = -Infinity;
    for (const v of grid.m) if (!Number.isNaN(v)) [low, high] = [Math.min(low, v), Math.max(high, v)];
    const unit = Math.max(0.01, (high - low) / (NOTHING - 1)), two = new DataView(new ArrayBuffer(grid.m.length * 2));
    grid.m.forEach((v, i) => two.setUint16(i * 2, Number.isNaN(v) ? NOTHING : Math.round((v - low) / unit), true));
    let text = '';
    for (let i = 0; i < two.byteLength; i++) text += String.fromCharCode(two.getUint8(i));
    return JSON.stringify({ ...head, cols: grid.cols, rows: grid.rows, step: grid.step, low, unit, m: root.btoa(text) });
  }
  /** { grid } for this place (null where the survey has nothing), or null: nothing is kept for it, or what is kept can't be read. */
  function unpack(text, place) {
    try {
      const k = JSON.parse(text);
      if (k.v !== 1 || k.lat !== place.lat || k.lon !== place.lon) return null;
      if (k.none) return { grid: null };
      const raw = root.atob(k.m), m = new Float32Array(k.cols * k.rows);
      if (!m.length || raw.length !== m.length * 2) return null;
      for (let i = 0; i < m.length; i++) {
        const v = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8;
        m[i] = v === NOTHING ? NaN : k.low + v * k.unit;
      }
      return { grid: { lat: k.lat, lon: k.lon, cols: k.cols, rows: k.rows, step: k.step, m } };
    } catch (_) { return null; }
  }

  let busy = null;                                                            // { key, answer }: two that ask at once wait for one reading
  /**
   * The land round the farm's place: from this device where it is kept, else read from the survey and kept.
   * @param place  { lat, lon }, or null: what was kept is dropped
   * @param store  js/store.js: loadBlob, saveBlob, clearBlob
   * @returns the grid, or null where there is no place or no survey. Throws where the survey can't be reached.
   */
  function of(place, store, get) {
    const key = place ? `${place.lat},${place.lon}` : '';
    if (busy && busy.key === key) return busy.answer;
    const mine = { key };
    mine.answer = (async () => {
      if (!place) {
        await store.clearBlob('land').catch(() => {});
        return null;
      }
      const kept = unpack(await store.loadBlob('land').catch(() => null), place);
      if (kept) return kept.grid;
      const grid = await read(place, get);
      if (busy === mine) await store.saveBlob('land', pack(place, grid)).catch(() => {});   // not kept: shown now, read again next time. A place given since is not written over
      return grid;
    })();
    busy = mine;
    const done = () => {
      if (busy === mine) busy = null;
    };
    mine.answer.then(done, done);
    return mine.answer;
  }

  const api = { of, read, pack, unpack, filesOf };
  root.LRFLand = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
