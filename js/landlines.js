/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The farm's land as height lines (js/land.js reads the heights): how far apart the lines stand, and a small picture of them. */
(function (root) {
  'use strict';
  const FOOT = 0.3048, STEPS = [1, 2, 3, 5, 10, 20, 50, 100, 200, 500];       // feet a person would choose
  const MOST = 15;                                                            // more lines than this and the land reads as a pattern

  /** The part of a grid `wide` by `high` meters round the farm, as { from, cols, rows }: whole points, never past the grid. */
  function part(grid, wide, high) {
    const cols = Math.min(grid.cols, Math.round(wide / grid.step)), rows = Math.min(grid.rows, Math.round(high / grid.step));
    return { cols, rows, from: Math.floor((grid.rows - rows) / 2) * grid.cols + Math.floor((grid.cols - cols) / 2) };
  }
  /** Feet from one line to the next, chosen from how much the land rises: flat ground gets close lines, a mountain far ones. */
  function step(grid, wide, high) {
    const { from, cols, rows } = part(grid, wide, high);
    let low = Infinity, top = -Infinity;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const v = grid.m[from + r * grid.cols + c];
      if (v < low) low = v;                                                   // NaN is neither, so open water says nothing
      if (v > top) top = v;
    }
    const rise = (top - low) / FOOT;
    return rise > 0 ? STEPS.find(s => rise / s <= MOST) || STEPS[STEPS.length - 1] : null;
  }
  /** Draw the land round the farm on a canvas, as wide as `wide` meters: a paler green the higher it lies, and a line every `every` feet. */
  function paint(canvas, grid, wide, every) {
    const W = canvas.width, H = canvas.height, high = wide * H / W, ink = canvas.getContext('2d'), out = ink.createImageData(W, H);
    const { from, cols, rows } = part(grid, wide, high), at = new Float32Array(W * H).fill(NaN);
    const m = (r, c) => grid.m[from + r * grid.cols + c];
    let low = Infinity, top = -Infinity;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / (W - 1) * (cols - 1.001), v = y / (H - 1) * (rows - 1.001), c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r;
      const z = ((m(r, c) * (1 - a) + m(r, c + 1) * a) * (1 - b) + (m(r + 1, c) * (1 - a) + m(r + 1, c + 1) * a) * b) / FOOT;
      at[y * W + x] = z;
      if (z < low) low = z;
      if (z > top) top = z;
    }
    const known = z => !Number.isNaN(z), crosses = (z, next) => known(next) && Math.floor(z / every) !== Math.floor(next / every);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, z = at[i], t = (z - low) / (top - low || 1);
      const line = every && (x + 1 < W && crosses(z, at[i + 1]) || y + 1 < H && crosses(z, at[i + W]));
      const color = !known(z) ? [214, 228, 232] : line ? [104, 154, 127] : [159 + 42 * t, 205 + 26 * t, 180 + 34 * t];
      out.data.set([...color, 255], i * 4);
    }
    ink.putImageData(out, 0, 0);
  }

  const api = { step, paint };
  root.LRFLandLines = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
