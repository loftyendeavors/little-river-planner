'use strict';
// Loose seed counted in a photo (js/seedeye.js), without a browser, on pictures drawn here with a known number of seeds: on a sheet of
// paper, on a sheet on a table, half in the shade, touching; and what must never be offered as a count: nothing there, a heap, print.
// Then when the camera takes its picture (js/seedshots.js): after hands have moved and all lies still, once a lot.
// usage: node seed_eye_test.cjs <app-dir>
const path = require('path'), assert = require('assert');
const { countSeeds } = require(path.resolve(process.argv[2], 'js/seedeye.js'));
const { steady } = require(path.resolve(process.argv[2], 'js/seedshots.js'));
const details = [];
let passed = 0;
const test = (name, run) => { try { run(); passed++; } catch (e) { details.push({ name, error: String(e.message).slice(0, 700) }); } };

/** The same picture every time: a small number maker of its own. */
const dice = seed => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
function picture(paint, width = 1600, height = 1200, seed = 7) {
  const data = new Uint8ClampedArray(width * height * 4), roll = dice(seed);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const i = (y * width + x) * 4, noise = (roll() - 0.5) * 8, c = paint(x, y); data[i] = c[0] + noise; data[i + 1] = c[1] + noise; data[i + 2] = c[2] + noise; data[i + 3] = 255; }
  return { data, width, height };
}
const PAPER = () => [242, 240, 236], TAN = [188, 158, 108], CREAM = [226, 208, 158];
/** Seeds laid in rows, each a little out of its place, so none touch; pairs: how many of them have another against their side. */
function laid(n, { pairs = 0, long = 17, wide = 13, step = 78, x0 = 250, y0 = 220, across = 14 } = {}) {
  const roll = dice(n + 3), out = [];
  for (let i = 0; out.length < n; i++) {
    const seed = { x: x0 + (i % across) * step + roll() * 14, y: y0 + Math.floor(i / across) * step + roll() * 14, turn: roll() * Math.PI, long: long * (0.93 + roll() * 0.14), wide: wide * (0.93 + roll() * 0.14) };
    out.push(seed);
    if (i < pairs && out.length < n) out.push({ ...seed, x: seed.x - Math.sin(seed.turn) * wide * 1.9, y: seed.y + Math.cos(seed.turn) * wide * 1.9 });
  }
  return out;
}
const over = (seeds, color, under) => { const near = new Map(), cell = 60; for (const s of seeds) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const k = `${Math.floor(s.x / cell) + a},${Math.floor(s.y / cell) + b}`; near.set(k, [...(near.get(k) || []), s]); }
  return (x, y) => { for (const s of near.get(`${Math.floor(x / cell)},${Math.floor(y / cell)}`) || []) { const dx = x - s.x, dy = y - s.y, u = (dx * Math.cos(s.turn) + dy * Math.sin(s.turn)) / s.long, v = (dy * Math.cos(s.turn) - dx * Math.sin(s.turn)) / s.wide, d = u * u + v * v; if (d < 1) return color.map(c => c * (0.82 + 0.25 * (1 - d))); } return under(x, y); }; };
const near = (got, n, share) => { assert.strictEqual(got.why, '', `not offered: ${got.why} (${got.count})`); assert.ok(Math.abs(got.count - n) <= n * share, `${got.count} for ${n}`); assert.ok(got.low <= n && got.high >= n, `${n} is outside ${got.low} to ${got.high}`); assert.strictEqual(got.marks.length, got.count); };

test('84 seeds lying apart on paper are 84, each with a ring on it', () => {
  const seeds = laid(84), got = countSeeds(picture(over(seeds, TAN, PAPER)));
  near(got, 84, 0);
  for (const s of seeds) assert.ok(got.marks.some(m => Math.hypot(m.x - s.x, m.y - s.y) < s.wide), `no ring on the seed at ${Math.round(s.x)}, ${Math.round(s.y)}`);
});
test('pale seed on white paper', () => near(countSeeds(picture(over(laid(60), CREAM, PAPER))), 60, 0.02));
test('seeds that touch in pairs are two', () => near(countSeeds(picture(over(laid(90, { pairs: 25 }), TAN, PAPER))), 90, 0.04));
test('a shadow across the paper hides none', () => {
  const lit = over(laid(84), TAN, PAPER), shade = y => 1 - 0.4 / (1 + Math.exp((y - 520) / 6));
  near(countSeeds(picture((x, y) => lit(x, y).map((c, i) => c * (shade(y) + (1 - shade(y)) * i * 0.08)))), 84, 0.04);
});
test('a sheet that lies on a table is found, and the table counts for nothing', () => {
  const seeds = laid(40, { across: 8, x0: 560, y0: 420, step: 60, long: 12, wide: 9 }), sheet = over(seeds, TAN, PAPER);
  near(countSeeds(picture((x, y) => (x > 480 && x < 1120 && y > 340 && y < 860 ? sheet(x, y) : [104 + 9 * Math.sin(y / 3 + Math.sin(x / 90)), 76, 52]))), 40, 0.03);
});
test('the packet beside its seed counts for nothing', () => {
  // a photo of leaves and fruit under a label of small print, straight and a little askew
  const roll = dice(21), blots = Array.from({ length: 90 }, () => ({ x: roll() * 300, y: 170 + roll() * 230, r: 8 + roll() * 26, c: [[176, 44, 32], [72, 108, 48], [122, 30, 26], [38, 66, 30], [214, 120, 70]][Math.floor(roll() * 5)] }));
  const letters = Array.from({ length: 60 }, (_, i) => ({ x: 20 + (i % 15) * 17, y: 30 + Math.floor(i / 15) * 30, w: 4 + roll() * 8, h: 8 + roll() * 8 }));
  const packet = (x, y) => { const blot = y >= 170 && blots.filter(b => Math.hypot(x - b.x, y - b.y) < b.r).pop(); return blot ? blot.c : y >= 170 ? [60, 84, 44] : letters.some(l => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h) ? [44, 44, 48] : [232, 226, 212]; };
  const seeds = laid(60, { across: 10, x0: 600, y0: 330 }), sheet = over(seeds, TAN, PAPER);
  for (const lean of [0, 0.06]) near(countSeeds(picture((x, y) => { const u = (x - 120) + (y - 200) * lean, v = (y - 200) - (x - 120) * lean; return u >= 0 && u < 300 && v >= 0 && v < 400 ? packet(u, v) : sheet(x, y); })), 60, 0.03);
});
test('an empty sheet has none', () => assert.deepStrictEqual([countSeeds(picture(PAPER)).count, countSeeds(picture(PAPER)).why], [0, 'none']));
test('a heap is not offered: it is to be spread again', () => {
  const roll = dice(5), heap = Array.from({ length: 140 }, () => { const a = roll() * 6.3, r = Math.sqrt(roll()) * 130; return { x: 800 + Math.cos(a) * r, y: 600 + Math.sin(a) * r, turn: roll() * 3, long: 17, wide: 13 }; });
  assert.strictEqual(countSeeds(picture(over(heap.concat(laid(12, { y0: 200 })), TAN, PAPER))).why, 'crowded');
});
test('print is not offered as seed', () => {
  const roll = dice(9), letters = Array.from({ length: 160 }, (_, i) => ({ x: 260 + (i % 20) * 52, y: 260 + Math.floor(i / 20) * 80, w: 6 + roll() * 30, h: 8 + roll() * 34 }));
  assert.strictEqual(countSeeds(picture((x, y) => (letters.some(l => x >= l.x && x < l.x + l.w && y >= l.y && y < l.y + l.h && !(x > l.x + 6 && y > l.y + 6)) ? [40, 40, 44] : PAPER()))).why, 'mixed');
});
test('a photo that is not one says so', () => assert.throws(() => countSeeds({ width: 10, height: 10, data: new Uint8Array(4) }), /can’t be read/));

{
  /** Small gray pictures as the camera gives them, five a second. lot: where its seeds lie; hand: one is in the picture. */
  const roll = dice(3), frame = (lot, hand) => { const g = new Uint8Array(96 * 128).fill(225); for (let i = 0; i < lot; i++) g[(20 + (i * 7) % 80) * 96 + 10 + (i * 13) % 76] = 120; if (hand) g.fill(110, 96 * 40, 96 * 70); return g.map(v => v + Math.round((roll() - 0.5) * 6)); };
  const watch = () => { const eye = steady(), clock = { t: 0 }; return { eye, see: (lot, seconds, hand) => { let n = 0; for (let i = 0; i < seconds * 5; i++) n += eye.see(frame(lot, hand && i % 2), clock.t += 200) ? 1 : 0; return n; } }; };
  test('the picture is taken once a lot, when hands are gone and all lies still', () => {
    const { eye, see } = watch();
    assert.strictEqual(see(40, 2, true), 0, 'taken under a hand');
    assert.deepStrictEqual([see(40, 0.8), see(40, 6)], [0, 1], 'once, and not at once');
    eye.taken();
    assert.deepStrictEqual([see(40, 1, true), see(40, 5)], [0, 0], 'the lot already counted lies there still');
    assert.deepStrictEqual([see(70, 1, true), see(70, 5)], [0, 1], 'another lot');
    eye.again();
    assert.strictEqual(see(70, 5), 1, 'asked to count it again');
  });
}

const failed = details.map(d => d.name);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed, details }));
process.exit(failed.length ? 1 : 0);
