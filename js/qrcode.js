/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A web address as a QR code, for a phone's camera to open: LRFQrCode.make(text) gives its rows of true (dark) and false.
 *
 * Only what an address needs: bytes, the lowest level of repair and up to 106 characters, which all fit the sizes that have one block
 * (versions 1 to 5 of ISO/IEC 18004). It is made here so that no address is sent to a service that draws codes.
 */
(function (root) {
  'use strict';
  /** By version: codewords in all, and how many of them are for repair. */
  const SIZES = [[26, 7], [44, 10], [70, 15], [100, 20], [134, 26]];

  // ── repair codewords: Reed and Solomon's, over the field of 256 ──
  const EXP = [], LOG = [];
  for (let i = 0, x = 1; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x = x & 128 ? (x << 1) ^ 285 : x << 1;
  }
  const times = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
  function repair(data, n) {
    let by = [1];
    for (let i = 0; i < n; i++) by = [...by, 0].map((v, k) => v ^ (k ? times(by[k - 1], EXP[i]) : 0));
    const rest = [...data, ...Array(n).fill(0)];
    for (let i = 0; i < data.length; i++) {
      const lead = rest[i];
      for (let k = 0; lead && k < by.length; k++) rest[i + k] ^= times(by[k], lead);
    }
    return rest.slice(data.length);
  }

  function make(text) {
    const bytes = [...new TextEncoder().encode(text)], version = SIZES.findIndex(([all, fix]) => bytes.length + 2 <= all - fix) + 1;
    if (!version) throw new Error('That address is too long for a code.');
    const [all, fix] = SIZES[version - 1], size = 17 + version * 4;
    // the kind (bytes), how many, the bytes, and what fills the rest up
    const bits = [0, 1, 0, 0], put = (value, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((value >> i) & 1);
    };
    put(bytes.length, 8);
    for (const b of bytes) put(b, 8);
    put(0, 4);
    const data = Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));
    for (let i = 0; data.length < all - fix; i++) data.push(i % 2 ? 17 : 236);
    const words = [...data, ...repair(data, fix)];

    // what stands in every code: the three corners, the small square, the two rulers and the note of its kind
    const rows = Array.from({ length: size }, () => Array(size).fill(null)), set = (x, y, on) => {
      if (x >= 0 && y >= 0 && x < size && y < size) rows[y][x] = !!on;
    };
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) {
      const d = Math.max(Math.abs(x), Math.abs(y));
      set(cx + x, cy + y, d !== 2 && d !== 4);
    }
    if (version > 1) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(size - 7 + x, size - 7 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    for (let i = 8; i < size - 8; i++) {
      set(i, 6, i % 2 === 0);
      set(6, i, i % 2 === 0);
    }
    const NOTE = 0b111011111000100;   // lowest repair, the first of the eight patterns laid over it
    for (let i = 0; i < 15; i++) {
      const on = (NOTE >> i) & 1;
      if (i < 8) set(size - 1 - i, 8, on);
      else set(8, size - 15 + i, on);
      if (i < 6) set(8, i, on);
      else if (i < 8) set(8, i + 1, on);
      else set(i === 8 ? 7 : 14 - i, 8, on);
    }
    set(8, size - 8, true);

    // the words, two columns at a time from the right, up and down in turn
    let at = 0;
    for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right--;
      for (let i = 0; i < size; i++) for (const x of [right, right - 1]) {
        const y = up ? size - 1 - i : i;
        if (rows[y][x] !== null) continue;
        const on = at < words.length * 8 && (words[at >> 3] >> (7 - (at & 7))) & 1;
        rows[y][x] = !!on !== ((x + y) % 2 === 0);
        at++;
      }
    }
    return rows;
  }

  const api = { make };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFQrCode = api;
})(typeof window === 'undefined' ? globalThis : window);
