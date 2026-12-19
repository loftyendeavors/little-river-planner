// ==== round 15 begin ====
const HOUSE_RUNS = 3;
var HBNO15 = 4;
const runsOf = z => z.kind === 'bags' ? (z.runs || 1) : z.kind === 'house' ? HOUSE_RUNS : 1;
const maxDay15 = z => z.cap * runsOf(z);
function size15(z) {
 const a = days28(z, { mon: true, mins: 0 }).slice(14, 28), S0 = a[6].S, ide = rzIdeal(z.dry), days = 7 - (z.skip ? z.skip.length : 0);
 const use = a.slice(7).reduce((s, p) => s + p.et, 0), rain = a.slice(7).reduce((s, p) => s + p.rainOk, 0), gapIn = (ide - S0) / 100 * z.taw;
 const need = Math.max(0, use + gapIn - rain), raw = need / days / z.rate * 60, runs = runsOf(z), max = maxDay15(z);
 const endAt = m => days28(z, { mon: true, mins: m }).slice(14, 28)[13].S, f = Math.floor(raw / runs), c = Math.ceil(raw / runs);
 const perRun = Math.abs(endAt(f * runs) - ide) <= Math.abs(endAt(c * runs) - ide) ? f : c, mins = Math.min(max, perRun * runs), capped = perRun * runs > max;
 const b = days28(z, { mon: true, mins }).slice(14, 28);
 return { mins, raw, max, capped, use, rain, gapIn, need, S0, ide, days, end: b[13].S, low: Math.min(...b.slice(7).map(p => p.S)), was: z.now };
}
const SZ15 = {};
ZONES.forEach(z => { const r = size15(z); r.move = z.ch === 'skip'; SZ15[z.id] = r; if (!r.move) z.now = r.mins; else { r.mins = z.now; const b = days28(z, { mon: true }).slice(14, 28); r.end = b[13].S; r.low = Math.min(...b.slice(7).map(p => p.S)); } });
function oneoff15(z) {
 const a = days28(z).slice(14, 28), dry = z.dry, ide = rzIdeal(dry), low = Math.min(...a.slice(NOW + 1).map(p => p.S));
 if (low >= dry) return null;
 const day = 12, want = (ide - a[13].S) / 100 * z.taw, raw = want / z.rate * 60, per = z.kind === 'bags' ? z.runs : 1;
 let m = Math.max(1, Math.round(raw / per)) * per; const capped = m > z.cap * per; if (capped) m = z.cap * per;
 const b = days28(z, { extra: { [day]: m } }).slice(14, 28);
 return { day, mins: m, raw, capped, cap: z.cap * per, end: b[13].S, low: Math.min(...b.slice(NOW + 1).map(p => p.S)), was: a[13].S, before: low };
}
const OFF15 = {};
(function rebuildNeeds() {
 const keep = NEEDS.filter(n => n.kind !== 'press'), out = [];
 ZONES.forEach(z => { const r = oneoff15(z); if (!r) return; OFF15[z.id] = r;
  const clk = z.clock, off = clk === '205', house = z.kind !== 'out', when = house ? 'Saturday, 4 pm' : 'Saturday, 6 am';
  const cause = house ? '91° Saturday and Sunday' : 'Thursday’s rain didn’t come';
  const dIn = r.mins / 60 * z.rate, endW = RZW[rzState(r.end, z.dry)][0].toLowerCase();
  out.push({ id: 'p' + z.id, z: z.id, kind: 'press', t: z.n + ': ' + cause,
   s: (house ? 'Monday’s forecast said 84°.' : '0.35 in was counted in Monday’s minutes; 0.02 in fell.') + ' It goes under its refill point by Sunday.',
   p: 'One extra run ' + when + ', ' + (z.kind === 'bags' ? r.mins / z.runs + ' min × ' + z.runs : r.mins + ' min'), extra: { [r.day]: r.mins },
   cap: r.capped ? 'Held at the hard maximum, ' + r.cap + ' min: ends Sunday ' + endW + ', not ideal.' : '',
   note: r.capped ? 'Held at the hard maximum, ' + r.cap + ' min.' : '',
   after: 'Approved 10:42 am. Saturday only. ' + (off ? 'Waits for 205: goes when it’s back.' : 'Sent to ' + (house ? 'the house clock' : clk) + ', read back.'),
   left: 'Left. The week runs as approved.' });
 });
 NEEDS.length = 0; out.concat(keep).forEach(n => NEEDS.push(n));
 Object.keys(NEEDNO).forEach(k => delete NEEDNO[k]); let no = 0;
 const rainZ = out.filter(n => ZONES.find(z => z.id === n.z).kind === 'out'); if (rainZ.length) { no++; rainZ.forEach(n => { NEEDNO[n.z] = rainZ.length >= 3 ? no : (no++, no - 1); }); if (rainZ.length < 3) no--; }
 out.filter(n => ZONES.find(z => z.id === n.z).kind !== 'out').forEach(n => { NEEDNO[n.z] = ++no; });
 HBNO15 = no + 1;
 CHECKED.water = 'Checked against the new forecast, nothing to do: ' + ZONES.filter(z => !OFF15[z.id]).map(z => z.n).join(', ') + ' stay above their refill points to Sunday.';
})();
const _rzSayBase14 = rzSayBase;
rzSayBase = function (z, o) {
 o = o || {}; const y = _rzSayBase14(z, o), NOWD = o.mon ? 6 : (o.now == null ? NOW : o.now), a = days28(z, { extra: o.extra, mon: o.mon }).slice(14, 28), S0 = a[NOWD].S;
 if (y.act === 'Hold back') y.act = 'Water less';
 if (y.act === 'Water soon') y.act = 'Water by Monday';
 if (NOWD === 13 && !o.mon) { y.act = y.st === 'below' || y.st === 'near' ? 'Water today' : y.st === 'full' ? y.act : 'Keep it here';
  y.s = y.st === 'below' ? 'Ended the week under the refill point.' : y.st === 'near' ? 'Ended the week just above the refill point.' : y.st === 'full' ? y.s : 'Ended the week in the ideal band.'; }
 const left = (S0 - z.dry) / 100 * z.taw; y.left = left;
 y.leftT = left >= 0 ? f1(left) + ' in left above the refill point.' : f1(-left) + ' in under it.';
 return y;
};
const _ap14r = ap14;
ap14 = function (z, o) { o = o || {}; if (!o.mon && o.now != null && o.now !== NOW) return { z, mon: false, kind: 'none', say: '' }; return _ap14r(z, o); };
function groupNeeds15(list, s, set) {
 const rain = list.filter(q => q.kind === 'press' && /rain didn’t come/.test(q.t));
 if (rain.length < 3) return list;
 const ids = rain.map(q => q.id), zs = rain.map(q => ZONES.find(z => z.id === NEEDS.find(n => n.id === q.id).z)), all = st => Object.fromEntries(ids.map(i => [i, st]));
 const mins = rain.map(q => Object.values(NEEDS.find(n => n.id === q.id).extra)[0]), capN = rain.filter(q => NEEDS.find(n => n.id === q.id).cap).length;
 const open = rain.some(q => q.open), done = !open, st = s.need[ids[0]];
 const g = { ...rain[0], id: 'prain', grp: true, ids, zs, t: 'Thursday’s rain didn’t come: ' + rain.length + ' outside zones',
  s: '0.35 in was counted in Monday’s minutes; 0.02 in fell. ' + zs.map((z, k) => z.n + ' ' + mins[k] + ' min').join(', ') + '.' + (capN ? ' ' + capN + ' held at their hard maximum.' : ''),
  p: 'One extra run each, Saturday 6 am', open, done, doneT: st === 'ok' ? 'Approved 10:42 am. Saturday only. Sent to 175, read back; 205’s part waits until it’s back.' : 'Left. The week runs as approved.',
  ok: () => set({ need: { ...s.need, ...all('ok') } }), leave: () => set({ need: { ...s.need, ...all('left') } }), undo: () => { const n = { ...s.need }; ids.forEach(i => delete n[i]); set({ need: n }); },
  okT: 'Approve all ' + rain.length, grpU: (() => { const z = zs[0], m = mins.reduce((a, b) => a + b, 0) / mins.length; const u = udWater(z, { extraIn: m / 60 * z.rate }); u.fig = rain.length + ' zones, once'; return u; })() };
 return [g].concat(list.filter(q => !ids.includes(q.id)));
}
function needRow15(n, i) {
 if (n.id === 'prain') return { no: String(i + 1), zt: n.zs.length + ' outside zones', why1: 'rain didn’t come', big: '+' + Math.min(...n.zs.map(z => OFF15[z.id].mins)) + ' to ' + Math.max(...n.zs.map(z => OFF15[z.id].mins)) + ' min', when: 'Saturday 6 am', line: 'Rain didn’t come · ' + n.zs.length + ' zones, Sat', okS: 'Approve all', by: 'Sat, one press' };
 const z = ZONES.find(q => q.id === n.z); if (!z) return { no: String(i + 1) };
 const m = Object.values(n.extra || {})[0], out = z.kind === 'out', cause = out ? 'rain didn’t come' : '91° weekend';
 return { no: String(i + 1), zt: z.n, why1: cause, big: '+' + (z.kind === 'bags' ? m / z.runs + ' min × ' + z.runs : m + ' min'), when: out ? 'Saturday 6 am' : 'Saturday 4 pm', line: cause.replace(/^./, c => c.toUpperCase()) + ' · +' + m + ' min Sat', okS: 'Approve', by: '+' + m + ' min Sat' };
}
const SET15 = {};
const estOf = z => !SET15[z.id];
const _root14b = root14;
root14 = function (z, W, Hf, o) {
 o = o || {}; const s = _root14b(z, W, Hf, o);
 if (Hf < 120 || o.est === false) return s;
 const pm = s.t.filter(t => /^[+−]\d+$/.test(t.s)).map(t => +t.x);
 if (pm.length) s.t = s.t.filter(t => !(/^\.\d+$/.test(t.s) && pm.some(x => Math.abs(x - (+t.x - 9)) < 14)));
 if (o.now === 13 && !o.mon) s.t.forEach(t => { if (/^Last (week|wk) /.test(t.s)) t.s = t.s.replace(/^Last (week|wk)/, 'Week before'); else if (/^This (week, planned|wk) /.test(t.s)) t.s = t.s.replace(/^This (week, planned|wk)/, 'Last week'); });
 const Rm = W < 520 ? 74 : 90, set = SET15[z.id], lab = set ? 'set ' + set.on : 'estimated', x = W - Rm + 8;
 const rt = s.t.find(t => /^Refill \d+%$/.test(t.s)), td = s.t.find(t => t.s === 'Too dry' && +t.x === +n1(W - Rm + 10));
 if (rt) { const yR = +rt.y; s.t.push({ x: n1(x + 2), y: n1(yR + 17), s: lab, fs: 10.5, fw: 700, f: set ? '#15803d' : '#7d8c84', a: 'start', ls: '0' });
  if (td && +td.y < yR + 30) td.y = n1(yR + 31); }
 const off = !o.mon && !o.extra && (o.now == null || o.now === NOW) ? OFF15[z.id] : null, wk = o.mon ? SZ15[z.id] : null, cap = off && off.capped ? off.cap : wk && wk.capped ? wk.max : 0;
 const tdy = s.t.find(t => t.s === 'Too dry' && +t.x === +n1(W - Rm + 10)), row0 = Hf >= 230 ? 20 : 0, room = !tdy || (Hf - row0 - 24 - 58) > +tdy.y + 8;
 if (cap && room) { const row = row0, bB = Hf - row - 24, t1 = 'Hard max', t2 = cap + ' min' + (off ? ' a run' : ' a day');
  rc(s, x - 2, bB - 58, Rm - 8, 30, { rx: 7, f: '#fbf4e4', top: true });
  s.t.push({ x: n1(x + 4), y: n1(bB - 46), s: t1, fs: 10, fw: 700, f: '#a8650f', a: 'start', ls: '0' });
  s.t.push({ x: n1(x + 4), y: n1(bB - 33), s: t2, fs: 10.5, fw: 700, f: '#7a4a0c', a: 'start', ls: '0' }); }
 return s;
};
const CROP15 = {
 tomato: { n: 'tomato', L: [30, 40, 45, 30], kc: [.6, 1.15, .8], zr: 1.5, p: .4 },
 lettuce: { n: 'lettuce', L: [20, 30, 15, 10], kc: [.7, 1.0, .95], zr: .75, p: .3 },
 pea: { n: 'snap pea', L: [15, 25, 35, 15], kc: [.5, 1.15, 1.1], zr: 1.5, p: .35 },
 cuke: { n: 'cucumber', L: [20, 30, 40, 15], kc: [.6, 1.0, .75], zr: 1.5, p: .5 },
 bean: { n: 'bush bean', L: [20, 30, 30, 10], kc: [.5, 1.05, .9], zr: 1.25, p: .45 }
};
const AWC15 = 1.0;
function stage15(c, t) {
 const [a, b, m, l] = c.L, [ki, km, ke] = c.kc;
 const kc = t <= a ? ki : t <= a + b ? ki + (km - ki) * (t - a) / b : t <= a + b + m ? km : km + (ke - km) * Math.min(1, (t - a - b - m) / l);
 const zr = .5 + (c.zr - .5) * Math.min(1, t / (a + b));
 const st = t <= a ? 'young' : t <= a + b ? 'growing' : t <= a + b + m ? 'full' : 'late';
 return { kc, zr, taw: zr * AWC15, p: c.p, st };
}
const LINE15 = .34 * 20 / 100 * 60 * 231 / 144 / 70;
const BEDZ15 = {
 o1: { garden: 'Front Field South', valve: 'beds 1 to 9 drawn as one valve', et0: .245, beds: [
  { bed: 1, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 11', t: 52, lines: 4, set: true },
  { bed: 2, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 11', t: 52, lines: 4, set: true },
  { bed: 3, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 11', t: 52, lines: 4, set: true },
  { bed: 4, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 1', t: 62, lines: 4, set: false },
  { bed: 5, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 1', t: 62, lines: 4, set: false },
  { bed: 7, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 1', t: 62, lines: 4, set: false },
  { bed: 8, crop: 'tomato', what: 'Tomatoes (Indeterminate)', in: 'May 1', t: 62, lines: 4, set: false },
  { bed: 9, crop: 'lettuce', what: 'Lettuce', in: 'Jun 15', t: 17, lines: 3, set: false }], empty: [6] },
 o3: { garden: 'Front Field North', valve: 'beds 1 to 4 drawn as one valve', et0: .2, beds: [
  { bed: 1, crop: 'lettuce', what: 'Lettuce', in: 'Jun 15', t: 17, lines: 3, set: true },
  { bed: 2, crop: 'pea', what: 'Snap pea', in: 'Apr 19', t: 74, lines: 2, set: false },
  { bed: 3, crop: 'cuke', what: 'Cucumber (Vining)', in: 'May 15', t: 48, lines: 2, set: false },
  { bed: 4, crop: 'bean', what: 'Bush bean', in: 'May 15', t: 48, lines: 2, set: false }], empty: [] }
};
const TUNE15 = 1.25;
function beds15(z, o) {
 o = o || {}; const def = BEDZ15[z.id], et0 = def.et0, wk = days28(z, { mon: true, mins: 0 }).slice(14, 28);
 const B = def.beds.map(b => { const c = CROP15[b.crop], g = stage15(c, b.t), rate = b.lines * LINE15, etc = et0 * g.kc, raw = g.taw * g.p;
  const refill = Math.round(100 * (1 - g.p)), ide = Math.round((refill + 8 + 96) / 2);
  return { ...b, c, g, rate, etc, raw, refill, ide, want: etc / rate * 60 }; });
 const lead = B.reduce((m, b) => b.want > m.want ? b : m), low = B.reduce((m, b) => b.want < m.want ? b : m), rawMin = B.reduce((m, b) => b.raw < m.raw ? b : m);
 const hotEt = Math.max(...wk.slice(7).map(p => p.et / z.et)) * rawMin.etc, runs = Math.max(1, Math.ceil(hotEt / rawMin.raw - 1e-9));
 const sim = (mins, lastMins) => B.map(b => { let S = 80; const pts = [];
  for (let i = 0; i < 14; i++) { const p = wk[i], k = p.et / z.et, m = i < 7 ? lastMins : mins, irr = m / 60 * b.rate, et = b.etc * k;
   S += (irr + p.rain - et) / b.g.taw * 100; S = Math.max(0, Math.min(100, S)); pts.push(S); } return pts; });
 const last = Math.min(z.cap, Math.round(lead.want)), s0 = sim(0, last), L0 = s0[B.indexOf(lead)][6];
 const useL = wk.slice(7).reduce((s, p) => s + lead.etc * p.et / z.et, 0), rain = wk.slice(7).reduce((s, p) => s + p.rainOk, 0);
 const sized = Math.min(z.cap, Math.round(Math.max(0, useL + (lead.ide - L0) / 100 * lead.g.taw - rain) / 7 / lead.rate * 60));
 const mins = o.mins == null ? sized : o.mins, S = sim(mins, last), spread = lead.want / low.want;
 let fix = null;
 if (spread > TUNE15 && B.length <= 6) { const opts = [1, 2, 3, 4, 5, 6];
  const tryAll = (i, cur) => { if (i === B.length) { const w = cur.map((n, k) => B[k].etc / (n * LINE15)); if (Math.max(...w) / Math.min(...w) > TUNE15) return;
    const ch = cur.filter((n, k) => n !== B[k].lines).length, d = cur.reduce((a, n, k) => a + Math.abs(n - B[k].lines), 0);
    if (!fix || ch < fix.ch || (ch === fix.ch && d < fix.d)) fix = { ch, d, lines: cur.slice(), wants: w }; return; }
   for (const n of opts) { cur.push(n); tryAll(i + 1, cur); cur.pop(); } };
  tryAll(0, []);
  if (fix) { const moved = B.filter((b, k) => fix.lines[k] !== b.lines);
   const to = [...new Set(moved.map((b, k) => fix.lines[B.indexOf(b)]))];
   fix.say = (moved.length === 1 ? 'Bed ' : 'Beds ') + moved.map(b => b.bed).join(moved.length === 2 ? ' and ' : ', ').replace(/, (\d+)$/, ' and $1') + ' to ' + (to.length === 1 ? to[0] + ' lines' : moved.map(b => fix.lines[B.indexOf(b)]).join('/') + ' lines')
    + ' (now ' + [...new Set(moved.map(b => b.lines))].join('/') + (moved.every(b => !b.set) ? ', not set' : '') + ')';
   fix.after = Math.max(...fix.wants) / Math.min(...fix.wants); } }
 return { def, B, lead, low, rawMin, runs, mins, sized, last, S, spread, out: spread > TUNE15, fix, capped: Math.round(Math.max(0, useL + (lead.ide - L0) / 100 * lead.g.taw - rain) / 7 / lead.rate * 60) > z.cap, avg: B.reduce((s, b) => s + b.rate, 0) / B.length };
}
function onLead15(v, b, L) {
 const pts = [[0, 0], [b.refill, L.refill], [b.ide, L.ide], [100, 100]];
 for (let i = 1; i < pts.length; i++) if (v <= pts[i][0]) { const [a0, a1] = pts[i - 1], [b0, b1] = pts[i]; return a1 + (b1 - a1) * (v - a0) / (b0 - a0); }
 return 100;
}
function rootBeds15(z, W, H, o) {
 o = o || {}; const R = beds15(z, o), L = R.lead, li = R.B.indexOf(L), dry = L.refill, ide = L.ide, s = S11(W, H, '');
 const Lm = 4, Rm = W < 520 ? 74 : 104, top = 26, barsH = 26, bot = H - (barsH + 34), dx = (W - Lm - Rm) / 14, X = k => Lm + dx * k + dx / 2, pw = W - Lm - Rm;
 const all = R.S.map((a, bi) => a.map(v => bi === li ? v : onLead15(v, R.B[bi], L)));
 const lo = Math.max(0, Math.min(dry - 24, ...all.flat()) - 4), hi = 104, y = v => bot - (Math.min(hi, v) - lo) / (hi - lo) * (bot - top);
 rc(s, Lm, y(hi), pw, y(96) - y(hi) + 1, { f: 'url(#nzWet)' }); rc(s, Lm, y(96), pw, y(dry + 8) - y(96) + 1, { f: 'url(#nzIdeal)' });
 rc(s, Lm, y(dry + 8), pw, y(dry) - y(dry + 8) + 1, { f: 'url(#nzNear)' }); rc(s, Lm, y(dry), pw, bot - y(dry), { f: 'url(#nzDry)' });
 pa(s, 'M' + n1(Lm) + ' ' + n1(y(ide)) + 'H' + n1(W - Rm), { s: '#ffffff', sw: 2, da: '2 6', o: .95 });
 pa(s, 'M' + n1(Lm) + ' ' + n1(y(dry)) + 'H' + n1(W - Rm), { s: '#9a4b12', sw: 2, cap: 'butt' });
 rc(s, Lm + dx * 7, top, 1, bot - top, { f: '#ffffff', o: .9 });
 const others = all.filter((a, bi) => bi !== li);
 if (others.length) { const up = [], dn = [];
  for (let k = 0; k < 14; k++) { const v = others.map(a => a[k]); up.push([X(k), y(Math.max(...v))]); dn.push([X(k), y(Math.min(...v))]); }
  pa(s, mono14(up) + 'L' + dn.slice().reverse().map(q => n1(q[0]) + ' ' + n1(q[1])).join('L') + 'Z', { f: '#ffffff', o: .5 });
  pa(s, mono14(up), { s: '#5d6c64', sw: 1, o: .5 }); pa(s, mono14(dn), { s: '#5d6c64', sw: 1, o: .5 });
  const lab = others.length === 1 ? 'Bed ' + R.B.filter((b, bi) => bi !== li)[0].bed : 'The other ' + others.length + ' beds';
  rc(s, W - Rm + 10, bot - 26, 14, 9, { rx: 2, f: '#dfe6e2', s: '#7d8c84', sw: .8 });
  tx(s, W - Rm + 28, bot - 18, 'faint:', { fs: 10.5, f: '#4c5e54' }); tx(s, W - Rm + 10, bot - 5, lab.replace('The other', 'the other'), { fs: 10.5, fw: 600, f: '#4c5e54' }); }
 const P = all[li].map((v, k) => [X(k), y(v)]), lvl = q => lo + (bot - q) / (bot - top) * (hi - lo);
 pa(s, mono14(P), { s: '#ffffff', sw: 9, o: .9 });
 monoSeg14(P).forEach(g => { const v = lvl((P[g.i][1] + P[g.i + 1][1]) / 2), fut = g.i >= 6; pa(s, g.d, { s: RZW[rzState(v, dry)][1], sw: fut ? 3.4 : 4.6, da: fut ? '7 5' : 'none' }); });
 const tX = X(6), tv = all[li][6], tst = rzState(tv, dry); ci(s, tX, y(tv), 6.5, { f: RZW[tst][1], s: '#fff', sw: 2.5 });
 rc(s, tX - .75, top, 1.5, bot - top, { f: '#16406f', o: .5, top: true }); tx(s, tX - 6, top + 12, 'Monday', { fs: 11, fw: 700, a: 'end', f: '#16406f' });
 const setT = 'Set by bed ' + L.bed + ', ' + L.c.n + ', ' + L.lines + ' lines' + (L.set ? '' : ' (drawn)');
 const sw = tw13(setT, 12, 700) + 20; rc(s, Lm + 8, 2, sw, 20, { rx: 10, f: '#13241c' }); tx(s, Lm + 18, 16, setT, { fs: 12, fw: 700, f: '#fff' });
 const tab = (yy, t, cc, bg) => { const w2 = tw13(t, 11, 700) + 16; rc(s, W - Rm + 8, yy - 10, w2, 20, { rx: 10, f: bg }); tx(s, W - Rm + 16, yy + 4, t, { fs: 11, fw: 700, f: cc }); };
 tab((y(hi) + y(96)) / 2 + 2, 'Too wet', '#ffffff', '#1f5a99'); tab(y(ide), 'Ideal', '#ffffff', '#15803d'); tab(y(dry), 'Refill ' + dry + '%', '#7a3e0c', '#f3d9b0');
 tx(s, W - Rm + 10, Math.min(bot - 4, y(dry) + 30), 'Too dry', { fs: 11, fw: 700, f: '#b4471a' });
 const bB = H - 22, mmax = Math.max(R.last, R.mins, 1);
 for (let k = 0; k < 14; k++) { const m = k < 7 ? R.last : R.mins, h = Math.max(4, m / mmax * barsH), x = Lm + dx * k + dx * .22, w3 = dx * .56;
  rc(s, x, bB - h, w3, h, { rx: Math.min(w3 / 2, 5), f: k < 7 ? 'url(#rzRun)' : 'url(#rzRunF)' });
  tx(s, X(k), H - 6, DAYS[k % 7][0], { fs: 11, fw: k === 7 ? 700 : 500, a: 'middle', f: k === 7 ? '#13241c' : '#7d8c84' }); }
 tx(s, W - Rm + 10, bB - 10, R.mins + ' min', { fs: 12, fw: 700, f: '#1d4f8a' }); tx(s, W - Rm + 10, bB + 4, R.runs > 1 ? 'in ' + R.runs + ' runs a day' : 'a day, one run', { fs: 10.5, f: T13.mute });
 s.label = z.n + ': the run is set by bed ' + L.bed + ' (' + L.c.n + ', ' + L.lines + ' lines), ' + R.mins + ' min a day in ' + R.runs + ' run' + (R.runs > 1 ? 's' : '') + '; the other beds a faint band.';
 return s;
}
spark14 = function (z, W, H, o) {
 o = o || {}; const y = rzSay(z, o), s = S11(W, H, z.n + ': ' + y.t + '. ' + y.s);
 if (o.readout !== false) { tx(s, 0, 17, y.t, { fs: 17, fw: 700, f: y.c }); tx(s, W, 17, y.s.replace(' as planned', '').replace('.', ''), { fs: 13, a: 'end', f: '#4c5e54' }); }
 const off = o.readout === false ? 0 : 26; placeScene(s, status14(z, W, 22, o), 0, off); placeScene(s, root14(z, W, H - off - 26, o), 0, off + 26);
 return s;
};
spark12 = function (z, W, H, o) { return spark14(z, W, Math.max(H, 94), o); };
function gapW15(z, now) { const sr = series14(z, { now: now == null ? NOW : now }); return sr.nowP.wg - sr.nowP.wn; }
LENSSAYS.gap = 'This week so far: water in against crop use. Plain is within a quarter inch.';
function outSay15(st) { const outs = ZONES.filter(z => z.kind === 'out'), more = outs.filter(z => z.now > z.last).length, less = outs.filter(z => z.now < z.last).length, keep = outs.length - more - less;
 const nd = outs.filter(z => NEEDS.some(n => n.z === z.id && !(st || {})[n.id]));
 return more + ' more water, ' + less + ' less, ' + keep + ' keep. ' + (nd.length >= 3 ? nd.length + ' need you: Thursday’s rain didn’t come.' : nd.length ? nd.map(z => z.n).join(' and ') + ' need' + (nd.length === 1 ? 's' : '') + ' you.' : 'None needs you.'); }
const capJoin15 = a => a.length <= 1 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
function mapSay15(k) {
 const outs = ZONES.filter(z => z.kind === 'out'), more = ZONES.filter(z => z.now > z.last && z.ch !== 'skip').map(z => z.n), less = ZONES.filter(z => z.now < z.last).map(z => z.n);
 if (k === 'need') { const nums = new Set(Object.values(NEEDNO)).size + 1, rainN = ZONES.filter(z => OFF15[z.id] && z.kind === 'out').length; return nums + ' numbers, as in Needs you: the ' + rainN + ' zones the rain missed share number 1, one card. Press one and its row opens. Everything plain needs nothing.'; }
 if (k === 'week') return 'More water: ' + capJoin15(more) + '. Less: ' + less.length + ' zones, autopilot bringing them down to Ideal. House A beds 2 to 4 a day off and cherry (bed 1) not: the move landed on the right valve.';
 if (k === 'gap') { const g = ZONES.map(z => ({ z, g: gapW15(z) })).filter(x => Math.abs(x.g) > TOL); return 'Friday, this week so far: ' + (g.length ? capJoin15(g.map(x => x.z.n + ' ' + f1(Math.abs(x.g)) + (x.g < 0 ? ' in short' : ' in over'))) : 'every zone within a quarter inch') + '. The missed rain shows here first.'; }
 if (k === 'o1') { const z = ZONES.find(q => q.id === 'o1'), y = rzSay(z), g = gapW15(z); return z.n + ': ' + udSay(udWater(z)).word.toLowerCase() + ' (' + z.last + ' → ' + z.now + ' min), ' + gapWord14(g).toLowerCase() + ' this week so far, ' + y.t.toLowerCase() + ' today: ' + y.leftT + ' The card is the zone panel in small: badge, status bar, root zone.'; }
 if (k === 'b2') { const z = ZONES.find(q => q.id === 'b2'), y = rzSay(z); return z.n + ' keeps: ' + minsWord(z, z.now) + ', ' + y.t.toLowerCase() + ' all week. Nothing to do, and the card says so in one look.'; }
 return '';
}
// ==== round 15 end ====
