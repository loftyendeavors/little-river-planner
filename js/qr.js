/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A square to point a camera at (a QR code, ISO/IEC 18004), for an address of up to 213 letters. Made here, so that an invitation is never shown to
 * a service that draws them.
 *
 *   LRFQR.make(text) -> rows of true (dark) and false, without the white edge a camera needs round them
 *
 * Bytes, at the level that can lose 15 of 100: a phone reads it off a screen with a thumb over a corner.
 */
(function (root) {
  'use strict';
  // for each size, 1 to 10: the letters of repair in a block, and the blocks as [how many, letters of the message in each]
  const SIZES = [[10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]];
  const CROSSES = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
  const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const room = size => SIZES[size - 1].slice(1).reduce((sum, [n, long]) => sum + n * long, 0);

  // ── the letters of repair (Reed-Solomon over 256, polynomial 0x11d) ──
  function times(a, b) {
    let out = 0;
    for (let i = 7; i >= 0; i--) out = (out << 1) ^ ((out >>> 7) * 0x11d) ^ (((b >>> i) & 1) * a);
    return out;
  }
  function divisor(n) {
    const out = Array(n).fill(0);
    out[n - 1] = 1;
    let by = 1;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) out[j] = times(out[j], by) ^ (out[j + 1] || 0);
      by = times(by, 2);
    }
    return out;
  }
  function repair(data, by) {
    const out = by.map(() => 0);
    for (const b of data) {
      const f = b ^ out.shift();
      out.push(0);
      by.forEach((c, i) => (out[i] ^= times(c, f)));
    }
    return out;
  }

  /** The message with its length before it and its filling after, cut in blocks, repaired and dealt out. */
  function letters(bytes, size) {
    const bits = [];
    const put = (value, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    };
    const all = room(size);
    put(4, 4);
    put(bytes.length, size < 10 ? 8 : 16);
    bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, all * 8 - bits.length));
    put(0, (8 - (bits.length % 8)) % 8);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let fill = 0xec; data.length < all; fill ^= 0xec ^ 0x11) data.push(fill);
    const [n, ...groups] = SIZES[size - 1];
    const by = divisor(n);
    const blocks = [];
    let from = 0;
    for (const [count, long] of groups) for (let i = 0; i < count; i++, from += long) blocks.push(data.slice(from, from + long));
    const fixes = blocks.map(block => repair(block, by));
    const deal = piles => Array.from({ length: Math.max(...piles.map(p => p.length)) }, (_, i) => piles.map(p => p[i])).flat().filter(b => b !== undefined);
    return [...deal(blocks), ...deal(fixes)];
  }

  /** How hard a pattern is to read: runs of one color, squares, what looks like a corner, and more of one color than the other. */
  function trouble(cells) {
    const n = cells.length;
    let sum = 0;
    let dark = 0;
    for (const lines of [cells, cells.map((_, x) => cells.map(row => row[x]))]) {
      for (const line of lines) {
        const text = line.map(c => (c ? '1' : '0')).join('');
        for (const [run] of text.matchAll(/0{5,}|1{5,}/g)) sum += run.length - 2;
        for (const corner of ['10111010000', '00001011101']) for (let i = text.indexOf(corner); i >= 0; i = text.indexOf(corner, i + 1)) sum += 40;
      }
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (cells[y][x]) dark += 1;
        if (x && y && cells[y][x] === cells[y][x - 1] && cells[y][x] === cells[y - 1][x] && cells[y][x] === cells[y - 1][x - 1]) sum += 3;
      }
    }
    return sum + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
  }

  function make(text) {
    const bytes = [...new TextEncoder().encode(text)];
    const size = SIZES.findIndex((_, i) => bytes.length * 8 + 4 + (i < 9 ? 8 : 16) <= room(i + 1) * 8) + 1;
    if (!size) throw new Error('That is too long for a code.');
    const n = size * 4 + 17;
    const cells = Array.from({ length: n }, () => Array(n).fill(false));
    const fixed = Array.from({ length: n }, () => Array(n).fill(false));
    const set = (x, y, dark) => {
      if (x < 0 || y < 0 || x >= n || y >= n) return;
      cells[y][x] = !!dark;
      fixed[y][x] = true;
    };
    for (let i = 0; i < n; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
      for (let dy = -4; dy <= 4; dy++) {
        for (let dx = -4; dx <= 4; dx++) {
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
        }
      }
    }
    const at = CROSSES[size - 1];
    const last = at.length - 1;
    at.forEach((cx, i) => at.forEach((cy, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    /** Which mask was laid over it, written twice round the corners; and the size, from the seventh on. */
    const say = mask => {
      let rem = mask;   // the level that loses 15 of 100 is written as two zeros before the mask
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
      const word = ((mask << 10) | rem) ^ 0x5412;
      const bit = i => (word >>> i) & 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6));
      set(8, 8, bit(7));
      set(7, 8, bit(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
      set(8, n - 8, true);
    };
    say(0);
    if (size >= 7) {
      let rem = size;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const word = (size << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const a = n - 11 + (i % 3);
        const b = Math.floor(i / 3);
        set(a, b, (word >>> i) & 1);
        set(b, a, (word >>> i) & 1);
      }
    }
    // the message runs up and down in pairs of columns, from the right, past the column of the timing marks
    const message = letters(bytes, size);
    let k = 0;
    for (let right = n - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let v = 0; v < n; v++) {
        for (const x of [right, right - 1]) {
          const y = ((right + 1) & 2) === 0 ? n - 1 - v : v;
          if (!fixed[y][x] && k < message.length * 8) {
            cells[y][x] = !!((message[k >>> 3] >>> (7 - (k & 7))) & 1);
            k += 1;
          }
        }
      }
    }
    const lay = mask => {
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[mask](x, y) === 0) cells[y][x] = !cells[y][x];
      say(mask);
    };
    let best = 0;
    let least = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      lay(mask);
      const now = trouble(cells);
      lay(mask);   // laid twice, it is gone
      if (now < least) {
        least = now;
        best = mask;
      }
    }
    lay(best);
    return cells;
  }

  const api = { make };
  root.LRFQR = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
