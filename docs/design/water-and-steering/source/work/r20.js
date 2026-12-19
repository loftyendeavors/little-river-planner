// ==== round 20 begin ====
// Round 20 (Dec 19 2026), kept as drawn. (Feed's turned-down 'rows' and 'edges' modes and the bag decision drawing are left out.)
const C20 = C19;
const minT20 = (z, m) => z.kind === 'bags' ? (m / z.runs) + ' min × ' + z.runs + ' runs' : m + ' min';
const dayT20 = (z, m) => minT20(z, m) + ' a day';
function pillW20(t, kind, o) { o = o || {}; const big = kind === 'sug' || kind === 'cap', sm = !!o.small, fs = big ? (sm ? 12.5 : 13.5) : (sm ? 11.5 : 12.5); return tw13(t, fs, big ? 700 : 600) + (sm ? 14 : 16) + (big && o.chev ? (sm ? 11 : 13) : 0); }
const in20 = v => (+v).toFixed(2);
const _straight18r20 = straight18;
straight18 = function (s, x0, x1, y, col, o) {
 if (!(o && o.lab === 'ahead')) return _straight18r20(s, x0, x1, y, col, o);
 const lab = 'forecast', lfs = o.lfs || 10.5, lw = tw13(lab, lfs, 700);
 if (Math.abs(x1 - x0) >= lw + 34) return _straight18r20(s, x0, x1, y, col, { ...o, lab });
 tx(s, x0 - 6, y + lfs * .36, lab, { fs: lfs, fw: 700, a: 'end', f: col }); return _straight18r20(s, x0, x1, y, col, { ...o, lab: null });
};
const _rzSay20 = rzSay;
rzSay = function (z, o) { const y = _rzSay20(z, o); if (y && y.act === 'Keep it here') y.act = 'No change needed'; return y; };
function cols20(s, r, state, xNowR, xSugL, y, W) {
 const z = r.z;
 const note = (x, t) => { if (x + 7 + tw13(t, 11.5, 700) <= W - 8) tx(s, x + 7, y + 4, t, { fs: 11.5, fw: 700, f: C20.amber }); };
 if (state === 'mon') {
  pill19(s, xNowR, y, minT20(z, z.last), 'now', { end: true });
  if (r.steer) { arr19(s, xNowR + 3, xSugL - 3, y); pill19(s, xSugL, y, minT20(z, z.now) + ', ' + (z.skip ? DAYS[z.skip[0]] + ' off' : 'steer'), 'steer', {}); return; }
  if (z.now === z.last) { pill19(s, xSugL, y, 'no change', 'keep', {}); return; }
  arr19(s, xNowR + 3, xSugL - 3, y);
  const t = minT20(z, z.now), po = { chev: chevN19(z.last, z.now), dir: z.now > z.last ? 'up' : 'down' };
  pill19(s, xSugL, y, t, 'sug', po); if (r.capped) note(xSugL + pillW20(t, 'sug', po), 'at its max');
  return;
 }
 if (state === 'fri') {
  pill19(s, xNowR, y, minT20(z, z.now), 'now', { end: true });
  const off = OFF15[z.id]; if (!off) return;
  tx(s, xNowR + 12, y + 4.5, '+', { fs: 14, fw: 700, a: 'middle', f: '#8a9a90' });
  const t = '+' + minT20(z, off.mins), po = { chev: chevN19(z.now, z.now + off.mins), dir: 'up' };
  pill19(s, xSugL, y, t, 'sug', po); if (off.capped) note(xSugL + pillW20(t, 'sug', po), 'at its max');
  return;
 }
 if (r.mins) pill19(s, xSugL, y, r.mins, 'keep', {});
}
function phone20(s, r, state, xEnd, y) {
 const z = r.z, o = { small: true, end: true };
 if (state === 'mon') {
  if (r.steer) { pill19(s, xEnd, y, minT20(z, z.now) + ', ' + (z.skip ? DAYS[z.skip[0]] + ' off' : 'steer'), 'steer', o); return; }
  if (z.now === z.last) { tx(s, xEnd, y + 4, minT20(z, z.now) + ' · no change', { fs: 11.5, fw: 600, a: 'end', f: C20.mute }); return; }
  pill19(s, xEnd, y, minT20(z, z.now), 'sug', { ...o, chev: chevN19(z.last, z.now), dir: z.now > z.last ? 'up' : 'down' }); return;
 }
 if (state === 'fri') {
  const off = OFF15[z.id];
  if (!off) { tx(s, xEnd, y + 4, minT20(z, z.now), { fs: 11.5, fw: 600, a: 'end', f: C20.mute }); return; }
  pill19(s, xEnd, y, '+' + minT20(z, off.mins) + (off.capped ? ' (max)' : ''), 'sug', { ...o, chev: chevN19(z.now, z.now + off.mins), dir: 'up' }); return;
 }
 if (r.mins) pill19(s, xEnd, y, r.mins, 'keep', o);
}
function weekEl20(zs, W, state, o) {
 o = o || {}; const wide = W >= 700, rowH = wide ? 34 : 54, nameW = wide ? 176 : 0, minsW = wide ? 300 : 0, headH = wide ? 98 : 96;
 const rows = zs.map(z => wkRow17(z, state)), keyH = state === 'mon' && !o.noKey ? 62 : 0, footH = state === 'mon' ? 0 : (wide ? 46 : 68);
 const H = headH + rows.length * rowH + keyH + footH + 22, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 16, f: '#ffffff', s: C20.line, sw: 1.5 });
 spark16(s, 22, 25, 8.5, C20.green); tx(s, 37, 30, o.title || 'Autopilot · the farm', { fs: 16, fw: 700, f: C20.ink });
 const sub = state === 'mon' ? 'Monday’s week: each root zone now → where it ends Sunday' : state === 'fri' ? 'Friday: each root zone today → where it ends Sunday' : 'Sunday: where the week ended';
 tx(s, 37, 48, wide ? sub : sub.split(':')[0], { fs: 12.5, f: C20.mute });
 if (wide) { rail17(s, W - 250, 30, 220, state); s.t.forEach(t => { if (t.s === 'lands') t.s = 'ends'; }); }
 const sx = wide ? nameW + 24 : 20, sw = wide ? W - sx - minsW - 34 : W - 40, y0 = headH + 4;
 const xSugL = W - 20 - 150, xNowR = xSugL - 24, xEnd = W - 16;
 if (wide) {
  const uT = state === 'mon' ? 'Minutes of water a day' : state === 'fri' ? 'Minutes of water on Saturday' : '', hN = state === 'mon' ? 'last week' : state === 'fri' ? 'as approved' : '', hS = state === 'mon' ? 'this week' : state === 'fri' ? 'one-off run, 6 am' : '';
  if (uT) tx(s, W - 20, y0 - 26, uT, { fs: 12, fw: 700, a: 'end', f: C20.ink });
  if (hN) { tx(s, xNowR, y0 - 8, hN, { fs: 11.5, fw: 700, a: 'end', f: C20.mute }); tx(s, xSugL, y0 - 8, hS, { fs: 11.5, fw: 700, f: C20.green }); }
  const st0 = strip17(S11(1, 1, ''), sx, y0 - 4, sw, rzMap17(50), { h: 0 });
  tx(s, sx + st0.wd / 2, y0 - 8, 'Too dry', { fs: 11.5, fw: 700, a: 'middle', f: '#b4471a' }); tx(s, sx + st0.wd + st0.wi / 2, y0 - 8, 'Ideal', { fs: 11.5, fw: 700, a: 'middle', f: C20.green }); tx(s, sx + st0.wd + st0.wi + st0.ww / 2, y0 - 8, 'Too wet', { fs: 11.5, fw: 700, a: 'middle', f: '#1f5a99' });
  tx(s, sx, y0 - 26, 'Root zone: ○ now → ● Sunday', { fs: 12, fw: 700, f: C20.ink });
 } else {
  const hT = state === 'mon' ? 'This week, minutes a day' : state === 'fri' ? 'One-off run, Saturday 6 am' : '';
  if (hT) tx(s, xEnd, 76, hT, { fs: 11.5, fw: 700, a: 'end', f: C20.green });
 }
 let inI = 0;
 rows.forEach((r, i) => { const z = r.z, yy = y0 + i * rowH + (wide ? 16 : 40), sy = yy - 4, ny = wide ? yy : yy - 23;
  if (i) rc(s, 16, y0 + i * rowH - (wide ? 1 : 0), W - 32, 1, { f: '#eef2ef' });
  const nx = r.steer ? 36 : 20; if (r.steer) steerMark17(s, 25, ny, 6.5);
  tx(s, nx, ny + 4.5, z.n, { fs: wide ? 13.5 : 13, fw: 600, f: r.steer ? C20.steer : C20.ink });
  const st = strip17(s, sx, sy, sw, rzMap17(z.dry), { h: 8 });
  const c0 = RZW[rzState(r.from, z.dry)][1], c1 = RZW[rzState(r.to, z.dry)][1], x0 = st.at(r.from), x1 = st.at(r.to), ay = wide ? 9.5 : 10;
  if (r.steer && r.low != null) { const xl = st.at(r.low); straight18(s, x0, x1, yy - ay, C20.steer, { sw: 2, hl: 7, hw: 7 }); rc(s, xl - 1.8, yy - 8, 3.6, 16, { rx: 1.8, f: C20.steer, top: true }); }
  else if (r.need && r.fix != null) { const xf = st.at(r.fix); pa(s, 'M' + n1(x0) + ' ' + n1(yy) + 'L' + n1(x1) + ' ' + n1(yy), { s: C20.amberFill, sw: 2 }); ci(s, x1, yy, 5, { f: '#ffffff', s: C20.amberFill, sw: 2 }); straight18(s, x1, xf, yy - ay, C20.green, { sw: 2, hl: 7, hw: 7 }); }
  else pa(s, 'M' + n1(x0) + ' ' + n1(yy) + 'L' + n1(x1) + ' ' + n1(yy), { s: c1, sw: 2.2, o: .7 });
  if (r.ghost != null) dot17(s, st, r.ghost, yy, 'ghost');
  if (!r.landed) dot17(s, st, r.from, yy, 'hollow', c0, 7);
  if (r.need && r.fix != null) dot17(s, st, r.fix, yy, 'solid', RZW[rzState(r.fix, z.dry)][1], 7); else dot17(s, st, r.to, yy, 'solid', c1, 7);
  if (rzState(r.landed ? r.to : (r.fix != null ? r.fix : r.to), z.dry) === 'opt') inI++;
  if (wide) cols20(s, r, state, xNowR, xSugL, yy, W); else phone20(s, r, state, xEnd, ny);
 });
 const yb = y0 + rows.length * rowH + 8, steerR = rows.filter(r => r.steer);
 if (state === 'mon' && !o.noKey) { const kT = o.approved ? 'Approved · Undo' : 'Approve the week · ' + ZONES.length + ' zones', kw = Math.min(W - 40, tw13(kT, 15, 700) + 44);
  key16(s, wide ? W - kw - 20 : 20, yb + 6, wide ? kw : W - 40, 44, kT, o.approved ? { dark: false, bg: C20.greenBg, fg: C20.green } : {});
  if (wide) tx(s, 20, yb + 33, inI + ' of ' + rows.length + ' zones end the week in Ideal' + (steerR.length ? '; ' + steerR.map(r => r.z.n).join(', ') + ' dips on purpose (' + (steerR[0].z.skip ? DAYF19[steerR[0].z.skip[0]] + ' off' : 'the steer') + ')' : ''), { fs: 13, fw: 600, f: C20.soft }); }
 if (state === 'fri') { const n = rows.filter(r => r.need).length, capN = rows.filter(r => r.need && r.capped).length;
  const L = wide ? [n + ' zones would fall below their refill point by Sunday. Green: one extra run on Saturday at 6 am, from Needs you.', capN ? 'At its max: held to the longest run set on Clocks; it would have run longer.' : '']
   : [n + ' zones would fall below their refill point by Sunday.', 'Green: one extra run on Saturday at 6 am.', capN ? '(max): held to the longest run set on Clocks.' : ''];
  L.filter(Boolean).forEach((t, i) => tx(s, 20, yb + 16 + i * 18, t, { fs: wide ? 12.5 : 12, f: C20.soft })); }
 if (state === 'sun') tx(s, 20, yb + 16, inI + ' of ' + rows.length + ' zones ended the week in Ideal.', { fs: 13, fw: 700, f: C20.green });
 s.label = (o.title || 'The farm') + ': ' + sub + '. ' + inI + ' of ' + rows.length + ' in Ideal by Sunday. Minutes of water a day.';
 return s;
}
weekEl17 = weekEl20;
function apEl20(z, W, o) {
 o = o || {}; const ap = ap14(z, o); if (!ap || ap.kind === 'none' || !ap.kind) return null;
 if (!!o.mon && z.ch === 'skip') return steerEl17(z, W, o);
 const wide = W >= 820, mid = !wide && W >= 520, P = 16, keep = ap.kind === 'keep' || ap.kind === 'done';
 if (keep) { const two = W < 520, H = two ? 70 : 52, s = S11(W, H, ''); rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#f7f9f7', s: C20.line, sw: 1.5 });
  spark16(s, 24, 27, 9, '#8a9a90'); tx(s, 40, 32, 'Autopilot', { fs: 16, fw: 700, f: C20.ink });
  const t = ap.kind === 'keep' ? 'No change this week: ' + dayT20(z, z.now) : 'One-off approved and drawn in'; tx(s, two ? 40 : 40 + tw13('Autopilot', 16, 700) + 10, two ? 54 : 32, t, { fs: two ? 12.5 : 13.5, fw: 600, f: C20.soft });
  if (ap.kind === 'done') { tx(s, W - 16, 32, 'Undo', { fs: 13, fw: 700, a: 'end', f: C20.ink }); rc(s, W - 16 - tw13('Undo', 13, 700), 35, tw13('Undo', 13, 700), 1.5, { f: C20.ink }); }
  s.label = 'Autopilot: ' + t; return s; }
 const week = ap.kind === 'week', sz = week ? SZ15[z.id] : null, off = week ? null : OFF15[z.id], bags = z.kind === 'bags';
 const aM = week ? z.last : z.now, ex = off ? off.mins : 0, bM = week ? z.now : z.now + ex, capped = week ? !!(sz && sz.capped) : !!(off && off.capped);
 const big = week ? dayT20(z, bM) : '+' + ex + ' min on Saturday', subT = week ? 'last week ' + dayT20(z, aM) : 'one extra run at 6 am, on top of ' + z.now + ' min';
 const capT = !capped ? '' : week ? 'Held at its max, ' + sz.max + ' min a day (wanted ' + Math.round(sz.raw) + ')' : 'Held at its max run, ' + off.cap + ' min (wanted ' + Math.round(off.raw) + ')';
 const end = ap.endB, lab = landT17(end, z.dry), lc = RZW[rzState(end, z.dry)][1];
 const kT = o.approved ? 'Approved · Undo' : week ? 'Approve the week · ' + ZONES.length + ' zones' : 'Approve the one-off', kw = tw13(kT, 15, 700) + 40, kh = 44, kOpt = o.approved ? { dark: false, bg: C20.greenBg, fg: C20.green } : {};
 const head = (s, x, y) => { spark16(s, x + 6, y - 5, 8.5, C20.green); tx(s, x + 21, y, 'Autopilot', { fs: 16, fw: 700, f: C20.ink }); };
 const figure = (s, x, y) => { const n = chevN19(aM, bM), dir = bM >= aM ? 'up' : 'down'; chev19(s, x + 6, y - 7, dir, n, C20.green, 4, 2.2);
  tx(s, x + 18, y, big, { fs: 21, fw: 700, f: C20.green }); tx(s, x, y + 21, subT, { fs: 12.5, f: C20.mute }); if (capT) tx(s, x, y + 40, capT, { fs: 12.5, fw: 700, f: C20.amber });
  return Math.max(tw13(big, 21, 700) * .9 + 18, tw13(subT, 12.5, 400), capT ? tw13(capT, 12.5, 700) * .9 : 0); };
 const stripAt = (s, x, y, w, words) => { const st = strip17(s, x, y, w, rzMap17(z.dry), words ? { words: ['Too dry', 'Ideal', 'Too wet'], wfs: wide ? 12 : 11 } : {}); const xd = dot17(s, st, end, y + 5, 'solid', lc); const lw = tw13(lab, 12.5, 700); tx(s, Math.min(Math.max(xd, x + lw / 2), x + w - lw / 2), y - 9, lab, { fs: 12.5, fw: 700, a: 'middle', f: lc }); };
 let s, H;
 if (wide) { H = capT ? 112 : 100; s = S11(W, H, ''); rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C20.line, sw: 1.5 });
  head(s, P, 30); tx(s, P + 21, 48, week ? 'Monday’s week' : 'One-off · Saturday 6 am', { fs: 12, f: C20.mute });
  const fw = figure(s, 176, 42), sx0 = 176 + fw + 30, sw = Math.min(280, W - kw - 46 - sx0); if (sw > 110) stripAt(s, sx0, H / 2 - 6, sw, true);
  key16(s, W - kw - 18, (H - kh) / 2 - 2, kw, kh, kT, kOpt); }
 else { const yF = 70, yS = yF + (capT ? 66 : 48);
  if (mid) { H = yS + 64; s = S11(W, H, ''); rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C20.line, sw: 1.5 });
   head(s, P, 30); tx(s, P + 21 + tw13('Autopilot', 16, 700) + 8, 30, '· ' + (week ? 'Monday’s week' : 'One-off · Saturday 6 am'), { fs: 12.5, f: C20.mute });
   figure(s, P, yF); const sx0 = Math.max(W * .56, P + 300); if (W - P - sx0 > 140) stripAt(s, sx0, yF - 12, W - P - sx0, true);
   key16(s, W - P - Math.max(kw, 240), H - kh - P, Math.max(kw, 240), kh, kT, kOpt); }
  else { H = yS + 30 + kh + P + 6; s = S11(W, H, ''); rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C20.line, sw: 1.5 });
   head(s, P, 30); tx(s, P + 21 + tw13('Autopilot', 16, 700) + 8, 30, '· ' + (week ? 'Monday’s week' : 'One-off · Sat 6 am'), { fs: 12.5, f: C20.mute });
   figure(s, P, yF); stripAt(s, P, yS + 8, W - 2 * P, false);
   key16(s, P, H - kh - P, W - 2 * P, kh, kT, kOpt); } }
 s.label = 'Autopilot: ' + (week ? dayT20(z, bM) + ', last week ' + dayT20(z, aM) : 'one extra run on Saturday, ' + ex + ' min') + (capT ? '; ' + capT.toLowerCase() : '') + '; ' + lab.toLowerCase() + '.';
 s.ap = ap; return s;
}
apEl16 = apEl20;
function grpEl20(q, W) {
 const zs = q.zs || [], ms = zs.map(z => OFF15[z.id]), n = zs.length, s = S11(W, 10, ''), rh = 22, narrow = W < 420;
 spark16(s, 9, 11, 7.5, C20.green); tx(s, 22, 16, narrow ? 'Autopilot · extra run, Sat 6 am' : 'Autopilot · one extra run, Saturday 6 am', { fs: 13, fw: 700, f: C20.ink });
 const mw = tw13('at its max', 11, 700), cw = narrow ? W : Math.min(W, 360);
 zs.forEach((z, k) => { const r = ms[k], y = 42 + k * rh; if (k) rc(s, 0, y - 15, cw, 1, { f: '#eef2ef' });
  tx(s, 0, y, z.n, { fs: 12.5, fw: 600, f: C20.ink });
  tx(s, cw - mw - 10, y, '+' + r.mins + ' min', { fs: 12.5, fw: 700, a: 'end', f: C20.green });
  if (r.capped) tx(s, cw, y, 'at its max', { fs: 11, fw: 700, a: 'end', f: C20.amber }); });
 const lo = Math.min(...ms.map(r => r.end)), hi = Math.max(...ms.map(r => r.end)), dry = Math.max(...zs.map(z => z.dry)), capN = ms.filter(r => r.capped).length;
 let H;
 if (narrow) { const ky = 42 + n * rh - 4; if (capN) tx(s, 0, ky, 'At its max: the longest run set on Clocks.', { fs: 11, f: C20.mute });
  const sy = ky + 52; tx(s, 0, sy - 30, 'Where they end on Sunday', { fs: 12, fw: 700, f: C20.soft }); span16(s, 0, sy, W, lo, hi, dry); H = sy + 30; }
 else { const sx = cw + 34, sw = W - sx - 6; tx(s, sx, 16, 'Where they end on Sunday', { fs: 12, fw: 700, f: C20.soft }); span16(s, sx, 56, sw, lo, hi, dry);
  H = 42 + n * rh + (capN ? 14 : -4); if (capN) tx(s, 0, H - 2, 'At its max: the longest run set on Clocks; it would have run longer.', { fs: 11, f: C20.mute }); H += 10; }
 s.H = H; s.vb = '0 0 ' + W + ' ' + H;
 s.label = 'Autopilot: one extra run each on Saturday at 6 am, ' + ms.map((r, k) => zs[k].n + ' ' + r.mins + ' min' + (r.capped ? ' (at its max)' : '')).join(', ') + '; they end Sunday between ' + Math.round(lo) + ' and ' + Math.round(hi) + '% of their usable water.';
 return s;
}
grpEl16 = grpEl20;
const _root14r20 = root14;
root14 = function (z, W, Hf, o) {
 o = o || {}; const s = _root14r20(z, W, Hf, o); if (Hf < 120) return s;
 const row = Hf >= 230 ? 20 : 0, H = Hf - row, NOWD = o.mon ? 6 : (o.now == null ? NOW : o.now), dry = z.dry, wl = W >= 600, bags = z.kind === 'bags';
 const L = 4, Rm = W < 520 ? 74 : 90, top = 14, bot = H - 70, dx = (W - L - Rm) / 14, X = k => L + dx * k + dx / 2, bB = H - 24, gx = W - Rm + 10;
 const a = days28(z, { extra: o.extra, mon: o.mon }).slice(14, 28), lo = Math.max(0, Math.min(dry - 24, ...a.map(p => p.S)) - 4), hi = 104, y = v => bot - (Math.min(hi, v) - lo) / (hi - lo) * (bot - top);
 const barR = r => r.f === 'url(#rzRun)' || r.f === 'url(#rzRunF)' || r.f === '#fbf4e4' || (+r.y > bot && (r.f === C18.ghostF || (r.s === '#15803d' && +r.sw === 2)));
 s.r = s.r.filter(r => !barR(r)); s.r2 = s.r2.filter(r => !barR(r));
 s.c = s.c.filter(c => !(c.f === '#b8c4bd' && +c.r === 2.2));
 s.t = s.t.filter(t => !(/^[+−]\d+$/.test(t.s) || (Math.abs(+t.x - gx) < 3 && +t.y > bot + 4) || t.s === 'Hard max' || /^\d+ min a (run|day)$/.test(t.s) && Math.abs(+t.x - (gx - 2 + 4)) < 3));
 s.t.forEach(t => { const m = /^(Last week|Last wk|Week before|This week, as last|This week, planned|This wk) (\d*\.\d+) in · crop (\d*\.\d+)$/.exec(t.s); if (!m) return;
  const lead = /^This/.test(m[1]) ? 'This week' : m[1] === 'Week before' ? 'Week before' : 'Last week', past = lead !== 'This week';
  t.s = wl ? lead + ': ' + in20(m[2]) + ' in, crop ' + (past ? 'used ' : 'needs ') + in20(m[3]) : (past ? (lead === 'Week before' ? 'Wk before ' : 'Last wk ') : 'This wk ') + in20(m[2]) + ' in, crop ' + in20(m[3]); });
 let lastT = -99; [100, 80, 60, 40, 20].filter(v => v >= lo + 3).forEach(v => { const yy = y(v); if (yy > bot - 6 || yy - lastT < 15) return; lastT = yy; rc(s, L, yy - .6, 4, 1.2, { f: '#24352c', o: .55 }); tx(s, L + 7, yy + 3.5, v + '%', { fs: 9.5, fw: 700, f: '#24352c', o: .66 }); });
 const axT = wl ? 'Root zone: % of usable water' : '% of usable water', xNow = X(NOWD);
 if (L + tw13(axT, 10.5, 700) + 14 < xNow) tx(s, L, top - 3.5, axT, { fs: 10.5, fw: 700, f: C20.soft });
 const ap = o.ap === false ? { kind: 'none' } : ap14(z, o), br = ap.kind === 'week' || ap.kind === 'oneoff';
 const minsAt = k => br && k > NOWD ? ap.b[k].mins : a[k].mins, chg = k => br && k > NOWD && ap.b[k].mins !== ap.a[k].mins;
 const mmax = Math.max(...a.map((p, k) => minsAt(k)), 1), bh = wl ? 28 : 20;
 for (let k = 0; k < 14; k++) { const m = minsAt(k), x = L + dx * k + dx * .2, w3 = dx * .6, fut = k > NOWD, c = chg(k), h = Math.max(wl ? 15 : 4, m / mmax * bh);
  if (m > 0) { rc(s, x, bB - h, w3, h, { rx: Math.min(w3 / 2, 5), f: c ? '#dcefe2' : fut ? 'url(#rzRunF)' : 'url(#rzRun)', s: c ? C20.green : 'none', sw: c ? 1.5 : 0 });
   const lab = String(Math.round(m)), show = wl || k === 0 || minsAt(k - 1) !== m;
   if (show) { if (wl && tw13(lab, 10, 700) < w3 + 2) tx(s, x + w3 / 2, bB - h / 2 + 3.6, lab, { fs: 10, fw: 700, a: 'middle', f: c ? C20.green : fut ? '#1d4f8a' : '#ffffff' });
    else tx(s, x + w3 / 2, bB - h - 3, lab, { fs: 9.5, fw: 700, a: 'middle', f: c ? C20.green : '#1d4f8a' }); } }
  else tx(s, x + w3 / 2, bB - 3, 'off', { fs: 9.5, fw: 700, a: 'middle', f: '#7d8c84' }); }
 const inc = inchesOf(z, z.now), G = bags ? [[(z.now / z.runs) + ' min a run', 1], [z.runs + ' runs a day', 0]] : wl ? [[z.now + ' min a day', 1]].concat(z.skip ? [[DAYF19[z.skip[0]] + ' off', 0]] : []) : [[z.now + ' min', 1], ['a day', 0]].concat(z.skip ? [[DAYS[z.skip[0]] + ' off', 0]] : []);
 if (wl) G.push([in20(inc.day) + ' in a day', 0], [in20(inc.week) + ' in a week', 1]); else G.push([in20(inc.week) + ' in', 1], ['a week', 0]);
 const occ = s.t.filter(t => Math.abs(+t.x - gx) < 10 && +t.y < bB - 30 && +t.y > top).map(t => +t.y), minTop = occ.length ? Math.max(...occ) + 13 : 0;
 let step = 12.5, yG = () => bB + 16 - (G.length - 1) * step - 9;
 if (yG() < minTop) { const k = G.findIndex(g => / in a day$/.test(g[0])); if (k >= 0) G.splice(k, 1); }
 if (yG() < minTop) step = 11.2;
 G.forEach(([t, b], i) => tx(s, gx, bB + 16 - (G.length - 1 - i) * step, t, { fs: b ? 11 : 10.5, fw: b ? 700 : 500, f: b ? '#1d4f8a' : T13.mute }));
 return s;
};
var FEEDP20 = 'axis';
const niceUp20 = (v, st) => Math.ceil(v / st) * st;
function feedEl20(id, W, o) {
 o = o || {}; const g = SUGG[id]; if (!g) return null; const v = suggView(id, null), F = v.F, AIM = FAIM[FEEDX[id].aim], one = g.basis === 'one' || g.basis === 'thin';
 const els = EL19.concat(Object.keys(F.after).filter(e => e === 'S' && (Math.round(F.after.S) !== Math.round(F.before.S) || F.after.S < AIM.S[0] || F.after.S > AIM.S[1])));
 const wide = W >= 640, n = els.length;
 const chartH = wide ? 236 : 226, H = wide ? Math.max(262, 64 + chartH + 10) : 96 + chartH + 128, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C20.line, sw: 1.5 });
 spark16(s, 22, 25, 8.5, C20.green); tx(s, 37, 30, 'Autopilot', { fs: 16, fw: 700, f: C20.ink });
 tx(s, 37 + tw13('Autopilot', 16, 700) + 8, 30, '· at the fill, ' + g.dueS, { fs: 12.5, f: C20.mute });
 const chipT = one ? 'Based on one reading' : 'Readings agree', cw = tw13(chipT, 11.5, 700) + 20, cx = wide ? W - cw - 22 : 18, cy = wide ? 14 : 44;
 rc(s, cx, cy, cw, 22, { rx: 11, f: one ? '#eef2ef' : '#e7eef8' }); tx(s, cx + 10, cy + 15, chipT, { fs: 11.5, fw: 700, f: one ? '#36453d' : '#1d3f73' });
 const y0 = wide ? 52 : 80, cL = wide ? 22 : 14, cR = wide ? W - 262 : W - 14;
 const capT = (e, a, b) => { const ra = Math.round(a), rb = Math.round(b); return rb === ra ? '' : (rb > ra ? '+' : '−') + Math.abs(rb - ra) + ' ppm'; };
 const col = (a, b) => Math.round(b) > Math.round(a) ? C20.green : Math.round(b) < Math.round(a) ? C20.blue : C20.mute;
 const M = niceUp20(Math.max(...els.map(e => Math.max(AIM[e][1], F.before[e], F.after[e]))) * 1.08, 50), top = y0 + 44, ph = chartH - 82, base = top + ph, yv = q => base - Math.min(q, M) / M * ph;
 const px = cL + 40, pw = cR - px, colW = pw / n, bw = Math.min(30, colW * .38);
 tx(s, cL, y0 + 8, 'ppm at the dripper, after the fill', { fs: 12, fw: 700, f: C20.soft });
 if (wide) { rc(s, cL + 222, y0 + 1, 16, 9, { rx: 3, f: '#d7ecdd' }); tx(s, cL + 243, y0 + 9, 'the crop’s aim', { fs: 11.5, f: C20.soft }); }
 else { rc(s, cL, y0 + 17, 16, 9, { rx: 3, f: '#d7ecdd' }); tx(s, cL + 21, y0 + 25, 'the crop’s aim', { fs: 11.5, f: C20.soft }); }
 for (let q = 0; q <= M; q += 50) { const yy = yv(q); rc(s, px - 4, yy - .5, pw + 4, 1, { f: q ? '#eef2ef' : '#c9d3cd' }); if (q % 100 === 0) tx(s, px - 8, yy + 3.5, String(q), { fs: 10.5, fw: 600, a: 'end', f: '#7d8c84' }); }
 els.forEach((e, k) => { const cxk = px + colW * k + colW / 2, x = cxk - bw / 2, a = F.before[e], b = F.after[e], [lo, hi] = AIM[e], c = col(a, b);
  rc(s, cxk - colW * .36, yv(hi), colW * .72, yv(lo) - yv(hi), { rx: 5, f: '#d7ecdd', o: .9 });
  rc(s, x, yv(Math.min(a, b)), bw, base - yv(Math.min(a, b)), { rx: 4, f: '#b4c1b9' });
  if (b > a + .5) rc(s, x, yv(b), bw, Math.max(3, yv(a) - yv(b)), { rx: 2, f: one ? '#e3f1e7' : C20.green, s: one ? C20.green : 'none', sw: one ? 1.8 : 0 });
  if (b < a - .5) rc(s, x, yv(a), bw, Math.max(3, yv(b) - yv(a)), { rx: 2, f: C18.ghostF });
  const ty = Math.min(yv(Math.max(a, b)), yv(hi)) - 8, ch = capT(e, a, b);
  tx(s, cxk, ty, String(Math.round(b)), { fs: 15, fw: 700, a: 'middle', f: ch ? c : C20.ink });
  if (ch) tx(s, cxk, ty - 17, ch, { fs: 11.5, fw: 700, a: 'middle', f: c });
  tx(s, cxk, base + 19, e, { fs: 16, fw: 700, a: 'middle', f: ch ? C20.ink : C20.mute });
  tx(s, cxk, base + 34, lo + '–' + hi, { fs: 10.5, a: 'middle', f: '#3f7a52' }); });
 tx(s, px - 8, base + 34, 'aim', { fs: 10.5, fw: 700, a: 'end', f: '#3f7a52' });
 const kT = o.st === 'acc' ? 'Accepted · Undo' : 'Accept at the fill', kw = tw13(kT, 15, 700) + 40, kh = 44, kOpt = o.st === 'acc' ? { dark: false, bg: C20.greenBg, fg: C20.green } : {};
 const lb = (g.add[2] * DX[id].tanks[g.add[0]][3]).toFixed(2).replace(/0$/, ''), recT = '+' + lb + ' lb ' + PROD[g.add[1]].n.toLowerCase(), recT2 = 'in tank ' + (g.add[0] + 1) + ', for its full ' + DX[id].tanks[g.add[0]][3] + ' gal';
 const keepT = 'Keep the recipe', ktw = tw13(keepT, 13, 700);
 if (wide) { const kw2 = Math.max(kw, 200), kx = W - 22 - kw2, ky = Math.max(100, H / 2 - 40); tx(s, kx, ky, recT, { fs: 13.5, fw: 700, f: C20.ink }); tx(s, kx, ky + 17, recT2, { fs: 12, f: C20.soft });
  key16(s, kx, ky + 34, kw2, kh, kT, kOpt); tx(s, kx + kw2 / 2, ky + 106, keepT, { fs: 13, fw: 700, a: 'middle', f: C20.ink }); rc(s, kx + kw2 / 2 - ktw / 2, ky + 109, ktw, 1.4, { f: C20.ink }); }
 else { tx(s, 16, H - 108, recT + ' ' + recT2, { fs: 12.5, fw: 600, f: C20.soft }); key16(s, 14, H - kh - 40, W - 28, kh, kT, kOpt); tx(s, W / 2, H - 13, keepT, { fs: 13, fw: 700, a: 'middle', f: C20.ink }); }
 const chg = els.filter(e => Math.round(F.after[e]) !== Math.round(F.before[e]));
 s.label = 'Autopilot at the fill: ' + chg.map(e => ELN[e].toLowerCase() + ' ' + Math.round(F.before[e]) + ' → ' + Math.round(F.after[e]) + ' ppm').join(', ') + '; ' + els.filter(e => !chg.includes(e)).map(e => e + ' ' + Math.round(F.after[e])).join(', ') + ' ppm, no change. ' + chipT + '. ' + recT + ' ' + recT2 + '.';
 return s;
}
feedEl17 = feedEl20;
function fmtFill20(w) {
 const cap = t => t.charAt(0).toUpperCase() + t.slice(1); let m;
 if ((m = /^If you accept: \+ (.+?) in tank (\d+), for the whole (\S+) gal$/.exec(w.t))) return { ...w, tk: 'Tank ' + m[2], pr: '+ ' + cap(m[1]) + ', if you accept', gal: 'full tank' };
 if ((m = /^Tank (\d+) · (.+?), for the whole (\S+) gal$/.exec(w.t))) return { ...w, tk: 'Tank ' + m[1], pr: m[2], gal: 'full tank' };
 if ((m = /^Tank (\d+) · (.+?), (\S+) gal to full$/.exec(w.t))) return { ...w, tk: 'Tank ' + m[1], pr: m[2], gal: m[3] + ' gal' };
 if ((m = /^(.+?), (\S+) gal to full$/.exec(w.t))) return { ...w, tk: 'Tank', pr: m[1], gal: m[2] + ' gal' };
 return { ...w, tk: '', pr: w.t, gal: '' };
}
const BASIS20 = { thin: 'one reading', 'one input': 'one reading', 'inputs agree': 'readings agree' };
function rec20(r) {
 let t = r.t, m;
 if ((m = /^Suggested: \+(.+?) (\d*\.?\d+) lb a gallon, tank (\d) \((.+)\)$/.exec(t))) t = 'Suggested: add ' + m[1] + ', ' + m[2] + ' lb a gallon of stock, tank ' + m[3] + ' (' + (BASIS20[m[4]] || m[4]) + ')';
 else if ((m = /^Suggested: (.+?) (\d*\.?\d+) → (\d*\.?\d+) \((.+)\)$/.exec(t))) t = 'Suggested: ' + m[1] + ' ' + m[2] + ' → ' + m[3] + ' lb a gallon of stock (' + (BASIS20[m[4]] || m[4]) + ')';
 else if (/\d/.test(t.replace(/\d+-\d+-\d+/g, '')) && !/^Suggested/.test(t)) t = t.replace(/ · /g, ', ').replace(/ \+ /g, ', ') + ' lb a gallon of stock';
 return { ...r, t, s: (r.s || '').replace(/^Rested on the walk:/, 'From the walk:'), who: r.who === 'Waiting' ? 'Waiting for you' : r.who };
}
function tankEl20(W, step, o) {
 o = o || {}; const cpt = !!o.compact, H = cpt ? 178 : 250, s = S11(W, H, ''), tw = cpt ? 64 : 92, x0 = cpt ? 70 : 92, top = cpt ? 16 : 34, bot = H - (cpt ? 14 : 30), lo = 10, hi = 35, y = v => bot - (v - lo) / (hi - lo) * (bot - top);
 const full = step >= 1 ? MM18.own[0] : MM18.tbl[0], refill = step >= 2 ? MM18.own[1] : MM18.tbl[1], rd = o.reading == null ? MM18.read[step] : o.reading;
 if (!cpt) tx(s, 0, 16, 'Bed 3 meter: the sensor’s own reading, %', { fs: 12.5, fw: 700, f: C20.soft });
 rc(s, x0 - 3, top - 3, tw + 6, bot - top + 6, { rx: 18, f: '#ffffff', s: '#9fb3bf', sw: 2.4 });
 const ix = x0 + 4, iw = tw - 8, band = (a, b, f) => rc(s, ix, y(Math.min(hi, b)), iw, y(Math.max(lo, a)) - y(Math.min(hi, b)), { f });
 band(full, hi, '#e4eef9'); band(refill + 2.5, full, '#e3f1e7'); band(refill, refill + 2.5, '#f4ecd3'); band(lo, refill, '#f3d6b4');
 const wy = y(rd); rc(s, ix, wy, iw, bot - wy - 2, { rx: 4, f: '#3f7fc0', o: .16 });
 pa(s, 'M' + n1(ix) + ' ' + n1(wy) + 'C' + n1(ix + iw * .17) + ' ' + n1(wy - 3) + ' ' + n1(ix + iw * .33) + ' ' + n1(wy - 3) + ' ' + n1(ix + iw / 2) + ' ' + n1(wy) + 'C' + n1(ix + iw * .67) + ' ' + n1(wy + 3) + ' ' + n1(ix + iw * .83) + ' ' + n1(wy + 3) + ' ' + n1(ix + iw) + ' ' + n1(wy), { s: '#3f7fc0', sw: 2.2 });
 tx(s, x0 + tw / 2, Math.min(bot - 8, wy + (cpt ? 18 : 22)), Math.round(rd) + '%', { fs: cpt ? 14 : 17, fw: 700, a: 'middle', f: '#1d4f8a' });
 const bw = (a, b, t, c) => tx(s, x0 - 10, (y(Math.min(hi, b)) + y(Math.max(lo, a))) / 2 + 4, t, { fs: cpt ? 10.5 : 11.5, fw: 700, a: 'end', f: c });
 bw(full, hi, 'Too wet', '#1f5a99'); bw(refill + 2.5, full, 'Ideal', C20.green); bw(lo, refill, 'Too dry', '#b4471a');
 const mark = (v, t, set, date) => { const yy = y(v); pa(s, 'M' + n1(x0 - 3) + ' ' + n1(yy) + 'H' + n1(x0 + tw + 12), { s: set ? C20.ink : '#c3ccc6', sw: set ? 2.4 : 1.6, cap: 'butt' });
  const lab = t + ' ' + v + '%', fs = cpt ? 10.5 : 11.5, lw = tw13(lab, fs, 700) + 14; rc(s, x0 + tw + 12, yy - 10, lw, 20, { rx: 10, f: set ? C20.ink : '#ffffff', s: set ? 'none' : '#d3dbd6', sw: set ? 0 : 1.2 });
  tx(s, x0 + tw + 19, yy + 4, lab, { fs, fw: 700, f: set ? '#ffffff' : '#7d8c84' }); tx(s, x0 + tw + 19, yy + (cpt ? 21 : 23), set ? 'marked ' + date : 'from the soil table', { fs: 10.5, f: set ? C20.soft : '#9aa8a0' }); };
 mark(full, 'Full', step >= 1, 'Mar 14'); mark(refill, 'Refill', step >= 2, 'May 30');
 s.label = 'The meter’s own scale: reading ' + Math.round(rd) + '%, full ' + full + '%, refill ' + refill + '%' + (step === 0 ? ', from the soil table' : step === 1 ? ', full marked' : ', both marked') + '.';
 return s;
}
function todoMeter20(W, step) {
 const wide = W >= 560, s = S11(W, 10, ''), tk = tankEl20(wide ? 300 : W - 24, step, {});
 rc(s, .75, .75, W - 1.5, 10, { rx: 16, f: '#fdf6ef', s: '#f1c8a8', sw: 1.5 });
 const chT = step >= 2 ? 'Done' : 'To do', cw = tw13(chT, 11, 700) + 16, cc = step >= 2 ? C20.green : '#b4471a'; rc(s, 18, 16, cw, 22, { rx: 11, f: '#ffffff', s: cc, sw: 1.5 }); tx(s, 26, 31, chT, { fs: 11, fw: 700, f: cc });
 tx(s, 18 + cw + 10, 32, 'Set House A bed 3’s meter', { fs: 17, fw: 700, f: C20.ink });
 const whenT = step >= 2 ? 'marked Mar 14 and May 30' : '3rd week of March, before planting'; if (wide) tx(s, W - 18, 32, whenT, { fs: 12.5, a: 'end', f: C20.mute }); else tx(s, 18, 56, whenT, { fs: 12.5, f: C20.mute });
 const ty = wide ? 52 : 70; placeScene(s, tk, wide ? 18 : 12, ty);
 const steps = [['Soak the bed', 'water it through the evening before'], ['Next morning: Mark full', 'its reading becomes the top of Ideal'], ['First hot day: Mark refill point', 'leaves droop at midday, recover by evening']];
 const lx = wide ? 360 : 18, ly0 = wide ? 76 : ty + tk.H + 18;
 steps.forEach((t, i) => { const yy = ly0 + i * 46, d = i === 0 ? step >= 1 : i === 1 ? step >= 1 : step >= 2, cur = !d && (i === (step === 0 ? 0 : 2));
  rc(s, lx, yy - 14, 20, 20, { rx: 10, f: d ? C20.green : '#ffffff', s: d ? C20.green : cur ? C20.ink : '#c3ccc6', sw: 1.8 });
  if (d) pa(s, 'M' + n1(lx + 5.5) + ' ' + n1(yy - 4) + 'L' + n1(lx + 8.5) + ' ' + n1(yy - .6) + 'L' + n1(lx + 14.5) + ' ' + n1(yy - 7.4), { s: '#ffffff', sw: 2.2 }); else tx(s, lx + 10, yy, String(i + 1), { fs: 11.5, fw: 700, a: 'middle', f: cur ? C20.ink : '#9aa8a0' });
  tx(s, lx + 28, yy, t[0], { fs: 14, fw: d || cur ? 700 : 600, f: d ? C20.soft : C20.ink }); tx(s, lx + 28, yy + 17, t[1], { fs: 12, f: C20.mute }); });
 const ky = ly0 + 3 * 46 + 4, kw = wide ? Math.min(220, (W - lx - 30) / 2) : (W - 46) / 2;
 const k1 = step >= 1 ? 'Full · marked' : 'Mark full', k2 = step >= 2 ? 'Refill · marked' : 'Mark refill point';
 key16(s, lx, ky, kw, 44, k1, step >= 1 ? { dark: false, bg: C20.greenBg, fg: C20.green, fs: 14 } : { fs: 14 });
 key16(s, lx + kw + 10, ky, kw, 44, k2, step >= 2 ? { dark: false, bg: C20.greenBg, fg: C20.green, fs: 14 } : { dark: step < 1 ? false : true, fs: 14 });
 const Hh = Math.max(ty + tk.H + 12, ky + 44 + 20); s.r[0].h = n1(Hh - 1.5); s.H = Hh; s.vb = '0 0 ' + W + ' ' + Hh;
 s.label = 'To do: set House A bed 3’s meter. ' + ['Estimated from the soil table.', 'Full is marked; the refill point next.', 'Both marked.'][step];
 return s;
}
function meterCard20(W, o) {
 o = o || {}; MET18.est = false;
 const M = meterSeries18(), z = M.z, now = M.now, wide = W >= 560, s = S11(W, 10, ''), dry = z.dry;
 rc(s, .75, .75, W - 1.5, 10, { rx: 16, f: '#ffffff', s: C20.line, sw: 1.5 });
 const px = 22, py = 26; rc(s, px - 7, py - 12, 14, 13, { rx: 4, f: C20.ink }); rc(s, px - 4.5, py + 1, 2.4, 11, { rx: 1.2, f: '#7d8c84' }); rc(s, px + 2.1, py + 1, 2.4, 11, { rx: 1.2, f: '#7d8c84' }); ci(s, px, py - 5.5, 2, { f: '#7ee0a1' });
 tx(s, 40, 30, z.n + ' · bed ' + MET18.bed, { fs: 16, fw: 700, f: C20.ink });
 tx(s, wide ? 40 + tw13(z.n + ' · bed ' + MET18.bed, 16, 700) + 10 : 40, wide ? 30 : 48, (wide ? '· ' : '') + 'Ecowitt meter, ' + MET18.depth + ' deep · read ' + MET18.read, { fs: 12.5, f: C20.mute });
 if (wide) tx(s, W - 18, 30, 'battery good · signal strong', { fs: 12, a: 'end', f: C20.mute });
 const tY = wide ? 50 : 64, tH = wide ? 104 : 96, gap = 10, tW = wide ? (W - 36 - gap * 2) / 3 : W - 28, tX = i => wide ? 18 + i * (tW + gap) : 14;
 const st = rzState(now.S, dry), sc = RZW[st][1], dE = M.dawn.map(p => p.ec), trT = Math.abs(dE[6] - dE[0]) < .08 ? 'steady' : dE[6] > dE[0] ? 'rising' : 'falling';
 const tMin = Math.round(Math.min(...M.H.map(p => p.t))), tMax = Math.round(Math.max(...M.H.map(p => p.t)));
 const t0y = tY, t0h = wide ? tH + 8 : 116; rc(s, tX(0), t0y, tW, t0h, { rx: 12, f: '#f5f8f6' });
 tx(s, tX(0) + 12, t0y + 20, 'Moisture', { fs: 12, fw: 700, f: C20.mute });
 const big = Math.round(now.S) + '%', bfs = wide ? 32 : 30, bw0 = tw13(big, bfs, 700) + 6; tx(s, tX(0) + 12, t0y + 22 + bfs, big, { fs: bfs, fw: 700, f: sc });
 tx(s, tX(0) + 12 + bw0 + 6, t0y + 22 + bfs, 'of usable water', { fs: 12.5, f: C20.soft });
 tx(s, tX(0) + 12, t0y + 22 + bfs + 19, RZW[st][0], { fs: 13.5, fw: 700, f: sc });
 tx(s, tX(0) + 12, t0y + t0h - 10, 'Sensor reads ' + Math.round(now.w) + '% (refill ' + MET18.refill + '%, full ' + MET18.full + '%)', { fs: 11.5, f: C20.mute });
 const gx = tX(0) + tW - 34, gy = t0y + 14, gh = t0h - 40, gwd = 20, gl = 10, ghh = 35, gyv = v => gy + gh - (v - gl) / (ghh - gl) * gh;
 rc(s, gx, gy, gwd, gh, { rx: 7, f: '#ffffff', s: '#9fb3bf', sw: 1.6 }); rc(s, gx + 2.5, gyv(now.w), gwd - 5, gy + gh - 2.5 - gyv(now.w), { rx: 3, f: '#3f7fc0', o: .3 });
 [MET18.full, MET18.refill].forEach(v => rc(s, gx - 3, gyv(v) - .8, gwd + 6, 1.6, { f: C20.ink }));
 tx(s, tX(0) + tW - 10, gy + gh + 14, 'Meter scale', { fs: 10.5, fw: 700, a: 'end', f: C20.ink });
 const tile = (i, lab, bigT, unit, sub, sub2) => { const x = tX(i), y = wide ? tY : t0y + t0h + gap + (i - 1) * (72 + gap), hh = wide ? tH + 8 : 72; rc(s, x, y, tW, hh, { rx: 12, f: '#f5f8f6' });
  tx(s, x + 12, y + 20, lab, { fs: 12, fw: 700, f: C20.mute }); const fs2 = wide ? 30 : 24; tx(s, x + 12, y + 20 + fs2 + 4, bigT, { fs: fs2, fw: 700, f: C20.ink });
  if (unit) tx(s, x + 12 + tw13(bigT, fs2, 700) + 5, y + 20 + fs2 + 4, unit, { fs: 12.5, fw: 600, f: C20.mute });
  if (wide) { tx(s, x + 12, y + hh - 26, sub, { fs: 12, f: C20.soft }); if (sub2) tx(s, x + 12, y + hh - 10, sub2, { fs: 11.5, f: C20.mute }); } else tx(s, x + tW - 12, y + 20 + fs2 + 4, sub, { fs: 12, a: 'end', f: C20.soft }); };
 tile(1, 'Soil EC', now.ec.toFixed(2), 'mS/cm', 'at dawn ' + dE[6].toFixed(2) + ' · ' + trT + ' this week', 'in the soil, not the drip or the drain');
 tile(2, 'Soil temperature', Math.round(now.t) + '°', 'F', tMin + '–' + tMax + '° this week', '');
 const tilesEnd = wide ? tY + tH + 8 : t0y + t0h + gap + 2 * (72 + gap) - gap, kY = tilesEnd + 18, keys = ['24 h', '7 days', 'Season'], kw = wide ? 74 : 70, kx0 = wide ? 18 : 14;
 rc(s, kx0, kY, kw * 3 + 6, 32, { rx: 10, f: '#eef2ef' });
 keys.forEach((k, i) => { const on = i === 1; if (on) rc(s, kx0 + 3 + i * kw, kY + 3, kw, 26, { rx: 8, f: '#ffffff', s: 'rgba(19,36,28,.12)', sw: 1 }); tx(s, kx0 + 3 + i * kw + kw / 2, kY + 21, k, { fs: 13, fw: on ? 700 : 500, a: 'middle', f: on ? C20.ink : C20.mute }); });
 if (wide) tx(s, W - 18, kY + 21, 'Sat June 26 to now', { fs: 12.5, a: 'end', f: C20.mute });
 const cx0 = wide ? 18 : 14, Rm = wide ? 104 : 60, cw = W - cx0 - Rm, total = 7 * 24, X = i => cx0 + (i / (total - 1)) * cw;
 let yTop = kY + 66;
 const panel = (ph, title, vals, lo, hi, opt) => { const yv = v => yTop + ph - (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * ph, y0 = yTop;
  tx(s, cx0, y0 - 8, title, { fs: 12.5, fw: 700, f: C20.soft });
  if (opt.bands) opt.bands(yv); else rc(s, cx0, y0, cw, ph, { rx: 6, f: '#f6f8f7' });
  for (let d = 1; d < 7; d++) rc(s, X(d * 24), y0, 1, ph, { f: '#ffffff', o: .9 });
  (opt.ticks || []).forEach(([v, t]) => { const yy = yv(v); rc(s, cx0, yy - .6, 4, 1.2, { f: '#24352c', o: .5 }); tx(s, cx0 + 7, yy + 3.5, t, { fs: 9.5, fw: 700, f: '#24352c', o: .66 }); });
  const P = vals.map((v, i) => [X(i), yv(v)]);
  if (opt.colAt) { pa(s, 'M' + P.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L'), { s: '#ffffff', sw: 5, o: .9 }); for (let i = 0; i < P.length - 1; i++) pa(s, 'M' + n1(P[i][0]) + ' ' + n1(P[i][1]) + 'L' + n1(P[i + 1][0]) + ' ' + n1(P[i + 1][1]), { s: opt.colAt(vals[i]), sw: 2.6 }); }
  else pa(s, 'M' + P.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L'), { s: opt.col, sw: opt.sw || 1.8, o: opt.o || 1 });
  if (opt.dots) opt.dots(yv);
  const e = P[P.length - 1], ec = opt.colAt ? opt.colAt(vals[vals.length - 1]) : opt.col; ci(s, e[0], e[1], 5, { f: ec, s: '#ffffff', sw: 2 });
  const ly = Math.max(y0 + 12, Math.min(y0 + ph, e[1] + 4)); tx(s, W - Rm + 10, ly, opt.now, { fs: wide ? 15 : 13, fw: 700, f: ec });
  if (opt.sub && wide) tx(s, W - Rm + 10, ly + 15, opt.sub, { fs: 11, f: C20.mute });
  yTop += ph + (wide ? 34 : 30); return yv; };
 const colS = v => RZW[rzState(v, dry)][1], sLo = Math.max(0, dry - 22), sHi = 104;
 panel(wide ? 124 : 100, 'Moisture: % of usable water', M.H.map(p => p.S), sLo, sHi, { colAt: colS, now: Math.round(now.S) + '%', sub: 'sensor ' + Math.round(now.w) + '%',
  ticks: [100, 80, 60, 40, 20].filter(v => v >= sLo + 4).map(v => [v, v + '%']),
  bands: yv => { rc(s, cx0, yv(sHi), cw, yv(96) - yv(sHi), { f: 'url(#nzWet)' }); rc(s, cx0, yv(96), cw, yv(dry + 8) - yv(96), { f: 'url(#nzIdeal)' }); rc(s, cx0, yv(dry + 8), cw, yv(dry) - yv(dry + 8), { f: 'url(#nzNear)' }); rc(s, cx0, yv(dry), cw, yv(sLo) - yv(dry), { f: 'url(#nzDry)' });
   pa(s, 'M' + n1(cx0) + ' ' + n1(yv(dry)) + 'H' + n1(cx0 + cw), { s: '#9a4b12', sw: 1.6, cap: 'butt' });
   if (wide) { tx(s, cx0 + cw - 6, yv(96) + 13, 'Full · sensor ' + MET18.full + '%', { fs: 10.5, fw: 700, a: 'end', f: '#1f5a99' }); tx(s, cx0 + cw - 6, yv(dry) + 13, 'Refill · sensor ' + MET18.refill + '%', { fs: 10.5, fw: 700, a: 'end', f: '#7a3e0c' }); } },
  dots: yv => { M.H.forEach((p, i) => { if (p.run) rc(s, X(i) - 1.2, yv(sLo) - 7, 2.4, 6, { rx: 1.2, f: C18.run }); });
   const thu = M.H.findIndex(p => p.day === 5 && p.h === 13); if (thu > 0) tx(s, X(thu), yv(sLo) - 12, wide ? 'Thursday off: the steer' : 'Thu off', { fs: 10.5, fw: 700, a: 'middle', f: C20.steer }); } });
 panel(wide ? 64 : 54, 'Soil EC: mS/cm', M.H.map(p => p.ec), 1.2, 2.2, { col: '#5b4a8a', sw: 1.4, o: .55, now: now.ec.toFixed(2), sub: 'dawn ' + dE[6].toFixed(2), ticks: [[2, '2.0'], [1.5, '1.5']],
  dots: yv => M.dawn.forEach(p => ci(s, X(M.H.indexOf(p)), yv(p.ec), 3.6, { f: '#5b4a8a', s: '#ffffff', sw: 1.5 })) });
 panel(wide ? 54 : 46, 'Soil temperature: °F', M.H.map(p => p.t), 58, 74, { col: '#b0632a', sw: 1.8, now: Math.round(now.t) + '°', ticks: [[70, '70°'], [60, '60°']] });
 const dl = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
 dl.forEach((d, i) => tx(s, X(i * 24 + 12), yTop - (wide ? 16 : 14), wide ? d : d[0], { fs: 11, fw: i === 6 ? 700 : 500, a: 'middle', f: i === 6 ? C20.ink : C20.mute }));
 let Hh = yTop - 4;
 if (wide) { tx(s, 18, Hh + 6, 'Blue ticks: each watering run. Dots: soil EC at dawn, the figure to compare day to day (it rises and falls with the water).', { fs: 12, f: C20.mute }); Hh += 22; }
 else { tx(s, 14, Hh + 4, 'Ticks: watering runs. Dots: soil EC at dawn.', { fs: 12, f: C20.mute }); Hh += 18; }
 s.r[0].h = n1(Hh - 1.5); s.H = Hh; s.vb = '0 0 ' + W + ' ' + Hh;
 s.label = 'Meter in ' + z.n + ', bed ' + MET18.bed + ': ' + Math.round(now.S) + '% of its usable water (' + RZW[st][0].toLowerCase() + '), sensor ' + Math.round(now.w) + '%; soil EC ' + now.ec.toFixed(2) + ' mS/cm (' + trT + ' at dawn); soil ' + Math.round(now.t) + '°F.';
 return s;
}
function scaleSheet20(W) {
 const M = meterSeries18(), s = S11(W, 10, ''), wide = W >= 560, tk = tankEl20(wide ? 300 : W - 28, 2, { reading: M.now.w });
 rc(s, .75, .75, W - 1.5, 10, { rx: 16, f: '#ffffff', s: C20.line, sw: 1.5 });
 tx(s, 18, 30, 'Bed 3 meter: its scale', { fs: 16, fw: 700, f: C20.ink }); tx(s, W - 18, 30, 'Close', { fs: 13, fw: 700, a: 'end', f: C20.ink });
 placeScene(s, tk, 14, 46);
 const lx = wide ? 340 : 18, ly = wide ? 84 : 46 + tk.H + 22;
 const L = [['Full 27%', 'marked Mar 14, the morning after the soak'], ['Refill 17%', 'marked May 30, the first hot day'], ['Ideal between them', 'what the zone chart and autopilot aim for']];
 L.forEach((t, i) => { tx(s, lx, ly + i * 42, t[0], { fs: 14, fw: 700, f: C20.ink }); tx(s, lx, ly + i * 42 + 17, t[1], { fs: 12, f: C20.mute }); });
 const ky = ly + 3 * 42 + 2; key16(s, lx, ky, wide ? 200 : W - 36, 40, 'Mark them again', { dark: false, fs: 13.5 });
 const Hh = Math.max(46 + tk.H + 14, ky + 40 + 18); s.r[0].h = n1(Hh - 1.5); s.H = Hh; s.vb = '0 0 ' + W + ' ' + Hh; s.label = 'The meter’s scale: full 27% and refill 17%, marked; reading ' + Math.round(M.now.w) + '%.';
 return s;
}
function seasonEl20(z, W, H) {
 const s = seasonEl19(z, W, H), wide = W >= 700, dry = z.dry, top = wide ? 96 : 136, bot = H - (wide ? 58 : 76), lo = dry - 26, hi = 104, y = q => bot - (Math.min(hi, q) - lo) / (hi - lo) * (bot - top);
 [100, 80, 60, 40].filter(v => v >= lo + 3).forEach(v => { const yy = y(v); rc(s, 0, yy - .6, 4, 1.2, { f: '#24352c', o: .55 }); tx(s, 7, yy + 3.5, v + '%', { fs: 10, fw: 700, f: '#24352c', o: .66 }); });
 tx(s, 0, top - 4, wide ? 'Root zone each evening: % of usable water' : '% of usable water', { fs: 10.5, fw: 700, f: C20.soft });
 if (!wide) s.t.filter(t => t.a === 'end' && t.f === C19.steer).forEach(t => { const x1 = +t.x, x0 = x1 - tw13(t.s, 11, 700), yy = +t.y - 4;
  s.c = s.c.filter(c => !(+c.x > x0 - 8 && +c.x < x1 && Math.abs(+c.y - yy) < 2 && c.f === C17.steerBg));
  s.p = s.p.filter(p => { const m = /^M(-?[\d.]+) (-?[\d.]+)/.exec(p.d || ''); return !(m && p.f === C17.steer && +m[1] > x0 - 12 && +m[1] < x1 && Math.abs(+m[2] - yy) < 6); }); });
 if (wide) { const R = [/^\d+ too wet$/, /^\d+ too dry$/, /^\d+ getting dry$/], ch = s.t.filter(t => R.some(r => r.test(t.s)) && +t.y === 35.5);
  if (ch.length === 3) { const rr = s.r.filter(r => +r.y === 18 && +r.h === 26); s.t = s.t.filter(t => !ch.includes(t)); s.r = s.r.filter(r => !rr.includes(r));
   let cx = W; ch.forEach((t, i) => { const tt = t.s.replace(/^(\d+) /, '$1 evenings '), w = tw13(tt, 12.5, 700) + 20; cx -= w; rc(s, cx, 18, w, 26, { rx: 13, f: rr[i] ? rr[i].f : '#eef2ef' }); tx(s, cx + 10, 35.5, tt, { fs: 12.5, fw: 700, f: t.f }); cx -= 8; }); } }
 return s;
}
const big20 = (d, x) => x.plan ? '—' : d === '0' ? 'Today' : d + (d === '1' ? ' day' : ' days');
// ==== round 20 end ====
