/* The geometry of the farm map, with no browser and no farm: made-up shapes only, so this runs anywhere.
 * usage: node mapgeo_test.cjs <dir holding mapgeo.js>
 */
'use strict';
const path = require('path');
const G = require(path.resolve(process.argv[2] || path.join(__dirname, '..', 'js'), 'mapgeo.js'));
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const bed = (id, x, y, rot = 0, W = 4, L = 40) => ({ id, x, y, rot, W, L });

// ── 1. frames ──
{
  const [u, v] = G.into(30, 10, 5), [x, y] = G.outOf(30, u, v);
  check('a point taken into a turned frame comes back where it was', near(x, 10) && near(y, 5), { x, y });
  check('a quarter turn still lies on the same lines; 45 degrees is as far off as a bed can be', near(G.offAxis(84, 174), 0) && near(G.offAxis(0, 45), 45) && near(G.offAxis(354, 0), 6));
  check('a frame is set upright: within 45 degrees of the photo, whatever the bed says', G.upright(84) === -6 && G.upright(354) === -6 && G.upright(172) === -8 && G.upright(90) === 0 && G.upright(0) === 0, [84, 354, 172, 90].map(G.upright));
  const b = G.box(bed('a', 100, 200, 0, 4, 40), 0);
  check('a square-on bed fills its own box', near(b.u0, 98) && near(b.u1, 102) && near(b.v0, 180) && near(b.v1, 220));
  const q = G.box(bed('a', 100, 200, 90, 4, 40), 0);
  check('a bed turned a quarter turn is as wide as it was long', near(q.u1 - q.u0, 40) && near(q.v1 - q.v0, 4));
  const c = G.corners(bed('a', 0, 0, 90, 4, 40));
  check('corners turn with the bed', c.every(([cx, cy]) => near(Math.abs(cx), 20) && near(Math.abs(cy), 2)), c);
  check('a tower is as wide along as across, whatever its turn', (() => { const [hu, hv] = G.half({ x: 0, y: 0, rot: 37, W: 6, L: 6, round: true }, 0); return near(hu, 3) && near(hv, 3); })());
  check('a group’s frame is the turn most of it shares', G.frameOf([bed('a', 0, 0, 84), bed('b', 0, 0, 84), bed('c', 0, 0, 10)]) === -6);
}

// ── 2. the guard rail: one bed may not lie on another ──
{
  const a = bed('a', 0, 0), b = bed('b', 4, 0), far = bed('c', 6, 0), cross = bed('d', 0, 0, 90);
  check('beds that share an edge do not overlap', !G.overlaps(a, b));
  check('beds a path apart do not overlap', !G.overlaps(a, far));
  check('a bed laid across another does', G.overlaps(a, cross));
  check('a bed moved half a width onto its neighbour does', G.overlaps(a, bed('b', 2, 0)));
  check('a turned bed is judged by its real corners, not its box', !G.overlaps(bed('a', 0, 0, 45, 4, 40), bed('b', 4.3, 4.3, 45, 4, 40)) && G.overlaps(bed('a', 0, 0, 45, 4, 40), bed('b', 2, 2, 45, 4, 40)));
  check('two beds are apart when a side of either one separates them, not only a side of the first', !G.overlaps(bed('a', 0, 0, 0, 4, 40), bed('b', 12.73, 12.73, 45, 4, 40)) && !G.overlaps(bed('b', 12.73, 12.73, 45, 4, 40), bed('a', 0, 0, 0, 4, 40)) && G.overlaps(bed('a', 0, 0, 0, 4, 40), bed('b', 11, 11, 45, 4, 40)));
  check('slack lets a hair of overlap pass, and no more', !G.overlaps(a, bed('b', 3.9, 0), 0.1) && G.overlaps(a, bed('b', 3, 0), 0.1));
  const t = (id, x) => ({ id, x, y: 0, rot: 0, W: 2, L: 2, round: true });
  check('towers are judged as circles', !G.overlaps(t('a', 0), t('b', 2)) && G.overlaps(t('a', 0), t('b', 1.5)) && !G.overlaps({ ...t('a', 0) }, { ...t('b', 1.5), y: 1.5 }));
  const was = bed('m', 2, 0), now = bed('m', 2.5, 0);
  check('an overlap that came with the plan is left alone', G.newOverlaps(now, was, [a]).length === 0);
  check('a new one is named', G.newOverlaps(bed('m', 2, 0), bed('m', 10, 0), [a, far]).map(s => s.id).join() === 'a');
  check('nothing has no size, so it overlaps nothing', !G.overlaps({ id: 'z', x: 0, y: 0, rot: 0, W: 0, L: 0 }, a));
}

// ── 3. snapping ──
{
  const row = [bed('1', 0, 0), bed('2', 6, 0), bed('3', 12, 0)], boxes = row.map(s => G.box(s, 0));
  check('the path a row keeps is read from the row', G.pathsOf(boxes, 'u').join() === '2', G.pathsOf(boxes, 'u'));
  check('beds end to end give their gap along the row', G.pathsOf([G.box(bed('a', 0, 0), 0), G.box(bed('b', 0, 43), 0)], 'v').join() === '3');
  check('beds that share no length keep no path between them', G.pathsOf([G.box(bed('a', 0, 0), 0), G.box(bed('b', 6, 100), 0)], 'u').length === 0);
  // a fourth bed dropped roughly where the row would continue
  const mv = G.box(bed('4', 18.3, 0.4), 0), s = G.snap(mv, boxes, 0.6, { u: [2.6] });
  check('a bed dropped near the end of a row takes the row’s own path, whatever paths are kept elsewhere, and lines its ends up', near(s.du, -0.3) && near(s.dv, -0.4), s);
  check('and says what it matched: a path and an edge', s.lines.some(l => l.kind === 'path' && l.axis === 'u' && l.gap === 2) && s.lines.some(l => l.kind === 'edge' && l.axis === 'v'), s.lines);
  const none = G.snap(G.box(bed('4', 30, 9), 0), boxes, 0.6, { u: [2] });
  check('out of reach, nothing pulls', none.du === 0 && none.dv === 0 && !none.lines.length, none);
  const left = G.snap(G.box(bed('0', -6.2, 0), 0), boxes, 0.6, {});
  check('the path is kept on the near side too', near(left.du, 0.2), left);
  const mid = G.snap(G.box(bed('s', 6.3, 60, 0, 4, 10), 0), boxes, 0.6, {});
  check('a short bed lines its middle up with the bed above it', near(mid.du, -0.3), mid);
  const half = G.snap({ u0: 2.2, u1: 6.2, u: 4.2, v0: 50, v1: 90, v: 70 }, [{ u0: 0, u1: 4, u: 2, v0: -20, v1: 20, v: 0 }], 0.6, {});
  check('a middle lines up with a middle only: a bed’s middle over a neighbour’s edge is not a line', half.du === 0, half);
  const end = G.snap(G.box(bed('4', 18, -0.6, 0, 4, 42), 0), boxes, 0.6, {}, { v: ['v1'] });
  check('stretching one end, only that end snaps', near(end.dv, -0.4) && end.du === 0, end);
  check('a path is preferred to an edge the same distance away', (() => { const r = G.snap({ u0: 4.5, u1: 8.5, u: 6.5, v0: -20, v1: 20, v: 0 }, [{ u0: -2, u1: 2, u: 0, v0: -20, v1: 20, v: 0 }, { u0: 5, u1: 9, u: 7, v0: 100, v1: 140, v: 120 }], 1, { u: [2] }); return r.lines.find(l => l.axis === 'u').kind === 'path'; })());
  // a row with a wider strip somewhere near: the bed between two others must not take that strip from the bed beyond its neighbour
  const odd = [bed('1', 0, 0), bed('2', 6, 0), bed('x', 6, 60), bed('y', 17.5, 60)].map(sh => G.box(sh, 0));
  const third = G.snap(G.box(bed('3', 12.7, 0), 0), odd, 0.9, { u: [7.5, 2.75] });
  check('a path is kept with the next space along, not with one two beds away', near(third.du, -0.7) && third.lines.some(l => l.kind === 'path' && l.gap === 2), third);
  const between = G.snap(G.box(bed('m', 6.4, 0), 0), [bed('1', 0, 0), bed('3', 12, 0)].map(sh => G.box(sh, 0)), 0.6, { u: [2] });
  const alone = G.snap(G.box(bed('n', 6.3, 0), 0), [G.box(bed('1', 0, 0), 0)], 0.6, { u: [2] });
  check('beside a bed that stands alone, the path comes from what is kept round about', near(alone.du, -0.3) && alone.lines.some(l => l.kind === 'path'), alone);
  check('between two beds, the path is kept on both sides at once where it fits', near(between.du, -0.4) && between.lines.filter(l => l.kind === 'path').length === 2, between);
  const t = G.snapTurn(83.2, [84, 0]);
  check('a turn settles on a neighbour’s line', t.snapped && near(t.angle, 84), t);
  check('or on a square one', G.snapTurn(91.5, []).angle === 90 && G.snapTurn(358.4, []).angle === 0);
  check('or, well clear of both, on a whole degree', (() => { const r = G.snapTurn(63.4, [84]); return !r.snapped && r.angle === 63; })());
  check('a neighbour at a quarter turn counts as the same line', near(G.snapTurn(173.1, [84]).angle, 174));
}

// ── 4. lining up, spacing, rows ──
{
  const group = [bed('a', 0, 3), bed('b', 7, -2, 0, 4, 30), bed('c', 15, 1)];
  const top = G.align(group, 'v0', 0), tops = group.map(s => top.get(s.id).y - s.L / 2);
  check('lining up one end leaves every bed starting on the same line', tops.every(t => near(t, tops[0])) && near(tops[0], Math.min(3 - 20, -2 - 15, 1 - 20)), tops);
  check('and moves nothing across', group.every(s => near(top.get(s.id).x, s.x)));
  const mids = G.align(group, 'v', 0);
  check('lining up middles puts them on the group’s middle', group.every(s => near(mids.get(s.id).y, mids.get('a').y)));
  const even = G.spread(group, 'u', null, 0);
  check('spacing evenly keeps the two ends and equals the paths between', near(even.moves.get('a').x, 0) && near(even.moves.get('c').x, 15) && near(even.moves.get('b').x, 7.5) && near(even.path, 3.5), [...even.moves]);
  const packed = G.spread(group, 'u', 2, 0);
  check('spacing to a path sets each bed that far from the last', near(packed.moves.get('b').x, 6) && near(packed.moves.get('c').x, 12));
  // the same, in a frame the beds are turned to
  const tilted = [bed('a', 0, 0, 30), bed('b', 9, 2, 30), bed('c', 14, 9, 30)], sp = G.spread(tilted, 'u', 2, 30);
  const us = tilted.map(s => G.into(30, sp.moves.get(s.id).x, sp.moves.get(s.id).y)[0]).sort((p, q) => p - q);
  check('turned beds are spaced across their own width, not across the photo', near(us[1] - us[0], 6) && near(us[2] - us[1], 6), us);
  check('and keep their place along their own length', tilted.every(s => near(G.into(30, sp.moves.get(s.id).x, sp.moves.get(s.id).y)[1], G.into(30, s.x, s.y)[1])));
  const eight = Array.from({ length: 8 }, (_, i) => bed(String(i + 1), i * 9, i % 3, 0, 4, 20));
  const rows = G.arrange(eight, { columns: 4, path: 2, endGap: 5 }, 0);
  check('arranged in rows: four across, a path between, the next row past the end gap', near(rows.get('2').x - rows.get('1').x, 6) && near(rows.get('5').y - rows.get('1').y, 25) && near(rows.get('5').x, rows.get('1').x) && near(rows.get('8').x, rows.get('4').x), [...rows]);
  check('the first corner stays where the group’s was', near(rows.get('1').x - 2, G.boxAll(eight, 0).u0) && near(rows.get('1').y - 10, G.boxAll(eight, 0).v0));
  const flipped = G.arrange([bed('a', 0, 0, 180), bed('b', 20, 0, 0)], { columns: 2, path: 2, endGap: 2 }, 0);
  check('a bed already on the lines keeps its own turn: its starting end does not swap', flipped.get('a').rot === 180 && flipped.get('b').rot === 0);
  const turned = G.turnAbout([bed('a', 10, 0), bed('b', 0, 10, 15)], 0, 0, 90);
  check('a group turned a quarter turn: each bed goes round the middle and turns with it', near(turned.get('a').x, 0) && near(turned.get('a').y, 10) && turned.get('a').rot === 90 && turned.get('b').rot === 105);
  const scaled = G.scaleAbout([bed('a', 10, 0), bed('b', 0, -4)], 0, 0, 1.5);
  check('a garden scaled to the photo: every centre moves out from the middle by the same share', near(scaled.get('a').x, 15) && near(scaled.get('b').y, -6));
  const longer = G.stretch(bed('a', 0, 0, 0, 4, 40), 'v1', 10);
  check('stretching an end lengthens the bed and leaves the other end where it was', near(longer.L, 50) && near(longer.y - longer.L / 2, -20) && near(longer.W, 4));
  const wider = G.stretch(bed('a', 0, 0, 90, 4, 40), 'u0', 2);
  check('stretching a side of a turned bed moves it the way the bed is turned', near(wider.W, 6) && near(wider.x, 0) && near(wider.y, -1), wider);
  check('a bed cannot be stretched to nothing', G.stretch(bed('a', 0, 0), 'v0', -100).L > 0);
  const order = G.reading([bed('x', 12, 0), bed('y', 0, 0), bed('z', 6, 0), bed('w', 0, 50)], 0).map(s => s.id).join('');
  check('beds are numbered as they read: across, then the next row', order === 'yzxw', order);
}

// ── 5. new ground ──
{
  const beds = G.fillBlock({ x: 100, y: 100, rot: 0, W: 100, L: 400 }, { bedFt: 4, pathFt: 2, pxPerFt: 4 });
  // 25 ft across: 4 beds take 4*4 + 3*2 = 22; a fifth would need 28
  check('a block is filled with as many beds as fit across it', beds.length === 4 && beds.every(b => b.w === 4 && b.l === 100 && b.rot === 0), beds);
  check('the beds are centred in the block, a path apart', near(beds[0].x + beds[3].x, 200) && near(beds[1].x - beds[0].x, 24) && beds.every(b => near(b.y, 100)));
  const wide = G.fillBlock({ x: 0, y: 0, rot: 0, W: 400, L: 100 }, { bedFt: 4, pathFt: 2, pxPerFt: 4 });
  check('a wide block runs its beds the long way: turned a quarter turn and stacked', wide.length === 4 && wide.every(b => b.rot === 90 && near(b.x, 0)) && near(wide[1].y - wide[0].y, 24), wide);
  const short = G.fillBlock({ x: 0, y: 0, rot: 0, W: 100, L: 400 }, { bedFt: 4, pathFt: 2, pxPerFt: 4, runs: 'short' });
  check('or the short way when asked: more beds, each the block’s width', short.length === 17 && short.every(b => b.l === 25 && b.rot === 90), short.length);
  const odd = G.fillBlock({ x: 0, y: 0, rot: 0, W: 100, L: 403 }, { bedFt: 3.5, pathFt: 1.5, pxPerFt: 4 });
  check('lengths come out in whole half feet, never longer than the block', odd.every(b => b.l === 100.5) && odd.length === 5, odd);
  check('a block too narrow for one bed holds none', G.fillBlock({ x: 0, y: 0, rot: 0, W: 10, L: 400 }, { bedFt: 4, pathFt: 2, pxPerFt: 4 }).length === 0);
  const tilt = G.fillBlock({ x: 0, y: 0, rot: 30, W: 100, L: 400 }, { bedFt: 4, pathFt: 2, pxPerFt: 4 });
  check('a turned block gives turned beds, spaced across their own width', tilt.every(b => b.rot === 30) && near(Math.hypot(tilt[1].x - tilt[0].x, tilt[1].y - tilt[0].y), 24));
  const filled = beds.map((b, i) => ({ id: String(i), x: b.x, y: b.y, rot: b.rot, W: b.w * 4, L: b.l * 4 }));
  check('beds made for a block never overlap one another', filled.every((p, i) => filled.every((q, j) => i >= j || !G.overlaps(p, q))));
  const next = G.nextInRow([bed('1', 0, 0), bed('2', 6, 0)], 8);
  check('the next bed of a row goes one step past the last', near(next.x, 12) && near(next.y, 0));
  const lone = G.nextInRow([bed('1', 0, 0, 90)], 2);
  check('a lone bed is followed across its width, a path away', near(lone.x, 0) && near(lone.y, 6) && lone.rot === 90, lone);
  check('new beds take the numbers after the highest in use', G.nextNames(['1', '2', '7'], 2).join() === '8,9');
  check('named spaces get the name with a number', G.nextNames(['East row'], 2, 'East row').join() === 'East row 2,East row 3');
  check('a garden with no beds starts at 1', G.nextNames([], 3).join() === '1,2,3');
  check('a name already in use is passed over', G.nextNames(['East row', 'East row 2'], 1, 'East row').join() === 'East row 3');
}

// ── 6. pots and crates: a crop keeps its place ──
{
  const items = [{ id: 'a', from: 10, to: 60, n: 4 }, { id: 'b', from: 20, to: 40, n: 3 }, { id: 'c', from: 45, to: 90, n: 3 }, { id: 'd', from: 50, to: 70, n: 5 }];
  const S = G.seats(items, 12);
  check('the first crop in takes the first containers', S.get('a').join() === '0,1,2,3');
  check('the next stands beside it', S.get('b').join() === '4,5,6');
  check('a later crop takes the place a finished one left', S.get('c').join() === '4,5,6');
  check('and one that needs more room goes where it fits whole', S.get('d').join() === '7,8,9,10,11');
  check('first in is by the day a crop goes in, not by its name', (() => { const r = G.seats([{ id: 'a', from: 5, to: 9, n: 2 }, { id: 'z', from: 1, to: 9, n: 2 }], 4); return r.get('z').join() === '0,1' && r.get('a').join() === '2,3'; })());
  const clash = (p, q) => p.from <= q.to && q.from <= p.to && S.get(p.id).some(i => S.get(q.id).includes(i));
  check('no container holds two crops at once', items.every((p, i) => items.every((q, j) => i >= j || !clash(p, q))));
  check('a crop’s place is the same whichever day is asked: it is worked out once for the season', JSON.stringify([...G.seats(items, 12)]) === JSON.stringify([...S]));
  const pinned = G.seats([{ id: 'a', from: 10, to: 60, n: 4, pin: 8 }, { id: 'b', from: 20, to: 40, n: 3 }], 12);
  check('a place chosen by hand is kept', pinned.get('a').join() === '8,9,10,11' && pinned.get('b').join() === '0,1,2');
  const taken = G.seats([{ id: 'a', from: 10, to: 60, n: 4 }, { id: 'b', from: 20, to: 40, n: 3, pin: 2 }], 12);
  check('unless something already stands there: then the crop goes where there is room', taken.get('b').join() === '4,5,6');
  const split = G.seats([{ id: 'a', from: 1, to: 9, n: 2, pin: 2 }, { id: 'b', from: 2, to: 9, n: 3 }], 5);
  check('with no run long enough, a crop takes the free containers there are', split.get('b').join() === '0,1,4');
  const over = G.seats([{ id: 'a', from: 1, to: 9, n: 4 }, { id: 'b', from: 2, to: 9, n: 4 }], 6);
  check('a group that is over-full seats what it can and no more', over.get('a').length === 4 && over.get('b').join() === '4,5');
  check('a pin past the end of the group is not kept', G.seats([{ id: 'a', from: 1, to: 2, n: 3, pin: 10 }], 12).get('a').join() === '0,1,2' && G.seats([{ id: 'a', from: 1, to: 2, n: 3, pin: 9 }], 12).get('a').join() === '9,10,11');
  check('adding a later crop does not move an earlier one', (() => { const more = G.seats([...items, { id: 'e', from: 55, to: 80, n: 2 }], 14); return items.every(i => more.get(i.id).join() === G.seats(items, 14).get(i.id).join()); })());
}

// ── 7. the photo's scale ──
check('the scale comes from two points and the real distance between them', near(G.scaleFrom([0, 0], [300, 400], 125), 0.25) && G.scaleFrom([1, 1], [1, 1], 10) === null && G.scaleFrom([0, 0], [10, 0], 0) === null);

// ── 8. a garden's own ground (#180): stretched by its grips in real feet, and the pots it holds ──
{
  // a ground 12 × 30 ft at 2 map pixels a foot, turned 30 degrees: its middle at (100, 100)
  const k = 2, g = { x: 100, y: 100, rot: 30, W: 24, L: 60 }, pt = (lu, lv) => { const [x, y] = G.outOf(30, lu, lv); return [100 + x, 100 + y]; };
  const edge = (s, lu, lv) => { const [x, y] = G.outOf(s.rot, lu * s.W / 2, lv * s.L / 2); return [s.x + x, s.y + y]; };
  const same = (a, b) => near(a[0], b[0], 1e-6) && near(a[1], b[1], 1e-6);
  const wide = G.pullGround(g, 'u1', pt(18.2, 7), k, 0.5);
  check('the ground’s side dragged out sets its width in half feet, from the far side, and leaves its length', wide.w === 15 && near(wide.l, 30) && near(wide.W, 30) && near(wide.L, 60) && wide.rot === 30, wide);
  check('the side not dragged stays where it was: the ground stretches from it, along its own turn', same(edge(wide, -1, 0), edge(g, -1, 0)) && same(edge(wide, 1, 0), pt(18, 0)), [edge(wide, -1, 0), edge(g, -1, 0)]);
  const corner = G.pullGround(g, 'u0v0', pt(-12 - 3.04, -30 - 6.2), k, 0.5);
  check('a corner sets both: the corner across from it stays put', corner.w === 13.5 && corner.l === 33 && same(edge(corner, 1, 1), edge(g, 1, 1)), corner);
  const tenth = G.pullGround(g, 'v1', pt(0, 30 + 2.43), k, 0.1);
  check('in tenths of a foot when asked, and an end sets the length only', near(tenth.l, 31.2) && near(tenth.w, 12), tenth);
  check('it never turns inside out: past its far side it is the least size', G.pullGround(g, 'u1', pt(-40, 0), k, 0.5, 0.5).w === 0.5);
  const bedA = { id: 'a', x: 100, y: 100, rot: 30, W: 8, L: 50 };
  check('a ground holds the spaces inside it, turned as it is, and not one that sticks out', G.holds(g, [bedA]) && !G.holds({ ...g, W: 6 }, [bedA]) && !G.holds(g, [{ ...bedA, rot: 120 }]) && G.holds(g, [{ id: 't', x: 100, y: 100, rot: 0, W: 20, L: 20, round: true }]));
  check('a hair of slack lets a space on the very edge pass', G.holds({ ...g, W: 7.9 }, [bedA], 0.1) && !G.holds({ ...g, W: 7.9 }, [bedA], 0.01));
  // the expected example of the design note: 12 × 30 ft of ground, 1 ft square pots half a foot apart
  const pots = G.potsFit(12, 30, 1, 1, 0.5);
  check('a ground 12 × 30 ft holds 160 pots of 1 ft at half a foot apart: 8 across and 20 down', pots.columns === 8 && pots.rows === 20 && pots.count === 160, pots);
  const exact = G.potsFit(11.5, 29.5, 1, 1, 0.5);
  check('no gap is needed past the last pot: 11.5 × 29.5 ft still holds 8 across and 20 down', exact.columns === 8 && exact.rows === 20 && exact.count === 160, exact);
  const tight = G.potsFit(12, 30, 1, 1, 0), none = G.potsFit(0.9, 30, 1, 1, 0.5), crate = G.potsFit(10, 10, 4 / 3, 2, 0.25);
  check('with no gap the pots stand edge to edge: 12 across and 30 down, 360', tight.columns === 12 && tight.rows === 30 && tight.count === 360, tight);
  check('a ground narrower than one pot holds none, and so does one with no size', none.columns === 0 && none.count === 0 && G.potsFit(0, 0, 1, 1).count === 0 && G.potsFit(10, 10, 0, 1).count === 0, none);
  check('crates count the gap only between them: 6 across and 4 down a 10 ft square', crate.columns === 6 && crate.rows === 4 && crate.count === 24, crate);
}

// ── a ground traced dot by dot (#213) ──
{
  // the expected example of the design note: 12 × 30 ft with a 6 × 10 ft corner cut out, 1 ft pots half a foot apart
  const L = [[0, 0], [6, 0], [6, 10], [12, 10], [12, 30], [0, 30]];
  check('the L-shaped outline’s area is 300 sq ft, either way round', near(G.outlineArea(L), 300) && near(G.outlineArea([...L].reverse()), 300), G.outlineArea(L));
  const sides = G.outlineSides(L);
  check('each side’s length is read, the closing side last', JSON.stringify(sides) === JSON.stringify([6, 10, 6, 20, 12, 30]), sides);
  const fit = G.potsFitIn(L, 1, 1, 0.5);
  check('the L-shaped outline holds 132 pots: the 160 of its box less the 28 places wholly or partly in the cut corner', fit.count === 132 && fit.columns === 8 && fit.rows === 20, fit);
  const rect = G.potsFitIn([[0, 0], [12, 0], [12, 30], [0, 30]], 1, 1, 0.5);
  check('an outline that is a rectangle holds what the rectangle holds: 160', rect.count === 160 && rect.count === G.potsFit(12, 30, 1, 1, 0.5).count, rect);
  check('a rectangle with no outline is counted as before', G.potsFit(12, 30, 1, 1, 0.5).count === 160);
  const where = L.map(([u, v]) => [u - 6, v - 15]);
  check('the grid starts at the outline’s first corner wherever its middle is: a 1.4 ft square holds one 1 ft pot', G.potsFitIn(where, 1, 1, 0.5).count === 132 && G.potsFitIn([[3, 3], [4.4, 3], [4.4, 4.4], [3, 4.4]], 1, 1, 0.5).count === 1);
  check('a pot touching the outline’s edge from inside counts, so does one past the cut; one across a side does not', G.outlineHoldsBox(L, 0, 6, 0, 1) && G.outlineHoldsBox(L, 5.5, 6.5, 10.5, 11.5) && !G.outlineHoldsBox(L, 5.5, 6.5, 9, 10));
  const bow = [[0, 0], [10, 0], [10, 10], [5, -4], [0, 10]];
  check('an outline whose sides cross is refused, in words', /crosses/.test(G.outlineFault(bow)), G.outlineFault(bow));
  check('fewer than three dots, or no area, is refused; the L is taken', /three/.test(G.outlineFault([[0, 0], [1, 1]])) && /area/.test(G.outlineFault([[0, 0], [1, 1], [2, 2]])) && G.outlineFault(L) === '');
  check('a point on the edge is inside; one in the cut corner is not', G.inOutline(L, [6, 5]) && G.inOutline(L, [3, 20]) && !G.inOutline(L, [9, 5]));
  // dots dropped on a turned map, k map pixels a foot: the ground's box and its outline in feet, and back to the same dots
  const k = 2.5, rot = 30, dots = L.map(([u, v]) => G.outOf(rot, (u + 40) * k, (v + 7) * k));
  const rec = G.outlineFrom(dots, rot, k), back = G.outlineOn(rec, rec.outline, k);
  check('dots on the map become a ground in feet: its box 12 × 30 ft at its turn, each dot about its middle', rec.w === 12 && rec.l === 30 && rec.rot === 30 && JSON.stringify(rec.outline[0]) === '[-6,-15]' && near(G.outlineArea(rec.outline), 300), rec);
  check('the outline drawn back on the map lands on the dots it came from', back.every((p, i) => near(p[0], dots[i][0], 0.02) && near(p[1], dots[i][1], 0.02)), back);
}

// ── whole spaces inside an outline, and an outline set about its middle (#213, second reading of 1b48dcc) ──
{
  const U = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]];
  const sq = (u0, u1, v0, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const turned = G.corners({ x: 5, y: 1.5, rot: 30, W: 2, L: 1 });
  check('a space across the gap of a U is not held though its corners are in the arms; one in an arm, or turned in the base, is',
    !G.outlineHoldsShape(U, sq(1, 9, 5, 6)) && G.outlineHoldsShape(U, sq(0.5, 2.5, 4, 9)) && G.outlineHoldsShape(U, turned) && !G.outlineHoldsShape(U, G.corners({ x: 5, y: 3, rot: 30, W: 2, L: 1 })));
  check('a notch whose dot lies inside a space, its sides through the space’s corners only, is not held',
    !G.outlineHoldsShape([[0, 0], [2, 0], [2, 2], [1, 1], [0, 2]], sq(0, 2, 0, 2)) && G.outlineHoldsShape([[0, 0], [2, 0], [2, 2], [0, 2]], sq(0, 2, 0, 2)));
  // the reviewer's U of d50fe37: 1 ft pots, 72 places (base 30, arms 42), one centred grid of 10 × 8 whose corners all lie in the arms
  const fitU = G.potsFitIn(U, 1, 1, 0), grid = G.corners({ x: 5, y: 5, rot: 0, W: 10, L: Math.ceil(fitU.count / fitU.columns) });
  check('on the U the pots are 72 in 10 columns, and the centred 10 × 8 grid is not held though its four corners are inside',
    fitU.count === 72 && fitU.columns === 10 && grid.every(c => G.inOutline(U, c)) && !G.outlineHoldsShape(U, grid), { fitU, grid });
  // a 5,000 ft ground in 0.5 ft crates: 100 million places, not counted, said so, quickly; asked again, the same answer from the cache
  const big = [[0, 0], [5000, 0], [5000, 5000], [0, 5000]], t0 = Date.now(), many = G.potsFitIn(big, 0.5, 0.5, 0), ms = Date.now() - t0;
  check('a 5,000 ft ground of 0.5 ft crates is too many to count, answered in under 50 ms, and the same again', many.tooMany === true && many.count === 0 && ms < 50 && G.potsFitIn(big, 0.5, 0.5, 0).tooMany === true, { many, ms });
  const again1 = G.potsFitIn(U, 1, 1, 0); again1.count = -1;
  check('a count kept for the next repaint is not changed by what a caller does with it', G.potsFitIn(U, 1, 1, 0).count === 72);
  const rec = G.outlineAbout({ x: 100, y: 50, rot: 0 }, [[1, 1], [7.01, 1], [4, 8.33]], 2);
  check('an outline set about its middle keeps each dot to the hundredth, its w and l read from its dots, the middle moved on the map',
    JSON.stringify(rec.outline) === '[[-3.01,-3.67],[3,-3.67],[-0.01,3.66]]' && rec.w === 6.01 && rec.l === 7.33 && near(rec.x, 108.02) && near(rec.y, 59.34), rec);
  const again = G.outlineAbout(rec, rec.outline, 2);
  check('set about its middle again, nothing moves', JSON.stringify(again) === JSON.stringify(rec), again);
}

// crates in netted rows (rows run down the length, `across` crates to a row, an aisle between rows)
{
  const g = G.crateGrid({ count: 12, columns: 4, across: 2, cw: 1, cl: 1, gap: 0, aisle: 2 });
  check('12 crates in rows of 2 with a 2 ft aisle: 6 ft wide, counted down the first row before the second',
    g.W === 6 && g.L === 3 && g.pos(5).join() === '1,2' && g.pos(6).join() === '4,0' && g.at(4.5, 1.2) === 8 && g.at(3, 1) === null, { W: g.W, L: g.L });
  const plain = G.crateGrid({ count: 6, columns: 3, cw: 1, cl: 1, gap: 0.5 });
  check('without rows the grid is the plain one it was', plain.W === 4 && plain.L === 2.5 && plain.pos(4).join() === '1.5,1.5');
  const m = G.seats([{ id: 'a', from: 0, to: 10, n: 2, crop: 'L' }, { id: 'b', from: 0, to: 10, n: 2, crop: 'K' }, { id: 'c', from: 5, to: 20, n: 3, crop: 'L' }, { id: 'e', from: 30, to: 40, n: 2, crop: 'L' }], 12, { band: 6 });
  check('one crop to a row; its later successions stay in its row', m.get('a').join() === '0,1' && m.get('b').join() === '6,7' && m.get('c').join() === '2,3,4' && m.get('e').join() === '0,1', [...m]);
  const s2 = G.seats([{ id: 'a', from: 0, to: 10, n: 4, crop: 'L' }, { id: 'c', from: 0, to: 10, n: 5, crop: 'L' }], 12, { band: 6 });
  check('a crop too big for what is left of its row spills into the next row', s2.get('c').join() === '4,5,6,7,8', [...s2]);
  const fit = G.netRowsFit(15, 50, 1, 2, 0, 2, 2.5);
  check('15 × 50 ft of 1 × 2 ft crates in rows of 2, 2.5 ft aisles: 3 rows of 25 deep (4 would need 15.5 ft)', fit.bands === 3 && fit.rows === 25 && fit.count === 150, fit);
  check('a 36" net covers two 16" crates a quarter foot apart, and none of a 40" crate', G.acrossUnder(3, 16 / 12, 0.25) === 2 && G.acrossUnder(3, 40 / 12) === 0);
  const ragged = G.crateGrid({ count: 10, columns: 5, across: 2, cw: 1, cl: 1, gap: 0, aisle: 2 });
  check('lines that are not a whole number of rows round up to whole rows: no crate past the group (#250 review)',
    ragged.columns === 6 && [...Array(10).keys()].every(i => ragged.pos(i)[0] + 1 <= ragged.W + 1e-9 && ragged.pos(i)[1] + 1 <= ragged.L + 1e-9 && ragged.at(ragged.pos(i)[0] + 0.5, ragged.pos(i)[1] + 0.5) === i), { W: ragged.W });
  const dflt = G.crateGrid({ count: 90, columns: 0, across: 3, cw: 1, cl: 1, aisle: 2 });
  check('90 crates, lines left blank, 3 across: every crate inside the group', [...Array(90).keys()].every(i => dflt.pos(i)[0] + 1 <= dflt.W + 1e-9 && dflt.pos(i)[1] + 1 <= dflt.L + 1e-9));
  check('the aisle unset is 2 ft, everywhere it is read', G.aisleOf({}) === 2 && G.aisleOf({ aisleFt: 0 }) === 0 && G.aisleOf({ aisleFt: 3 }) === 3);
}

finished = true;
