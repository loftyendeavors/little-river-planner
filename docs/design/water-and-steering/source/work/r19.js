// ==== round 19 begin ====
// (the parts later rounds use: pills and chevrons, the elements list, the season)
const C19 = { ink: '#13241c', mute: '#66756d', soft: '#5d6c64', line: '#d9e2dc', green: '#15803d', greenBg: '#e3f1e7', grey: '#eef2ef', greyT: '#66756d',
 amber: '#a8650f', amberFill: '#c98a2a', amberPale: '#f6e3bf', lid: '#7a4a0c', blue: '#1f5a99', bluePale: '#d6e5f5', steer: '#6b4fa0', steerBg: '#efeaf7' };
const DAYF19 = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const fmt19 = (z, m) => z.kind === 'bags' ? (m / z.runs) + ' × ' + z.runs : String(m);
const chevN19 = (a, b) => Math.abs(b - a) / Math.max(1, a) >= .25 ? 2 : 1;
function chev19(s, cx, cy, dir, n, col, sz, sw) {
 sz = sz || 4; const k = dir === 'up' ? -1 : 1, gap = sz * 1.05, y0 = cy - (n - 1) * gap / 2;
 for (let i = 0; i < n; i++) { const y = y0 + i * gap; pa(s, 'M' + n1(cx - sz) + ' ' + n1(y - k * sz * .5) + 'L' + n1(cx) + ' ' + n1(y + k * sz * .5) + 'L' + n1(cx + sz) + ' ' + n1(y - k * sz * .5), { s: col, sw: sw || 2 }); }
}
function lid19(s, x, y, w) { rc(s, x - 3, y - 3, w + 6, 3.2, { rx: 1.6, f: C19.lid }); }
function pill19(s, x, y, t, kind, o) {
 o = o || {}; const big = kind === 'sug' || kind === 'cap', sm = !!o.small, fs = big ? (sm ? 12.5 : 13.5) : (sm ? 11.5 : 12.5), h = big ? (sm ? 22 : 24) : (sm ? 20 : 22);
 const chN = big && o.chev ? o.chev : 0, cw = chN ? (sm ? 11 : 13) : 0, w = tw13(t, fs, big ? 700 : 600) + (sm ? 14 : 16) + cw, x0 = o.end ? x - w : x;
 const st = { now: [C19.grey, C19.greyT, 0], sug: [C19.green, '#ffffff', 0], cap: [C19.amberFill, '#ffffff', 0], steer: [C19.steerBg, C19.steer, '#cbbfe3'], keep: ['#ffffff', C19.mute, '#d3dbd6'] }[kind];
 rc(s, x0, y - h / 2, w, h, { rx: h / 2, f: st[0], s: st[2] || 'none', sw: st[2] ? 1.2 : 0 });
 if (chN) chev19(s, x0 + (sm ? 10 : 11), y, o.dir, chN, '#ffffff', sm ? 2.9 : 3.3, 1.9);
 tx(s, x0 + (sm ? 7 : 8) + cw, y + fs * .36, t, { fs, fw: big ? 700 : 600, f: st[1] });
 if (kind === 'cap') lid19(s, x0 + h / 2, y - h / 2, w - h);
 return x0;
}
function arr19(s, x0, x1, y) { pa(s, 'M' + n1(x0) + ' ' + n1(y) + 'H' + n1(x1 - 4), { s: '#8a9a90', sw: 1.6 }); head18(s, x1, y, 0, 6, 7, '#8a9a90'); }
const EL19 = ['N', 'P', 'K', 'Ca', 'Mg'];
function seasonEl19(z, W, H) {
 const d28 = days28(z, { extra: { 12: 14, 13: 14 } }).slice(0, 28).map(p => p.S), n9 = 9 * 7, ser = [], IRR = [.125, .13, .135, .085, .145]; let v0 = 88;
 for (let i = 0; i < n9 - 28; i++) { const et = (.08 + .0022 * i) * (1 + .3 * Math.sin(i * 1.7) + .15 * Math.sin(i * .6)); v0 = Math.max(0, Math.min(100, v0 + (IRR[Math.floor(i / 7)] - et) / z.taw * 100)); ser.push(v0); }
 const k0 = d28[0] - ser[ser.length - 1]; for (let i = 0; i < 7; i++) ser[ser.length - 7 + i] += k0 * (i + 1) / 8;
 d28.forEach(x => ser.push(x));
 const n = ser.length, dry = z.dry, wide = W >= 700, s = S11(W, H, '');
 const inI = ser.filter(q => rzState(q, dry) === 'opt').length, dr = ser.filter(q => rzState(q, dry) === 'below').length, wt = ser.filter(q => rzState(q, dry) === 'full').length, nr = ser.filter(q => rzState(q, dry) === 'near').length;
 const pct = Math.round(inI / n * 100);
 const hx = 0, hfs = wide ? 46 : 38, hw = tw13(pct + '%', hfs, 700) * 1.12 + 14; tx(s, hx, 42, pct + '%', { fs: hfs, fw: 700, f: C19.green }); tx(s, hx + hw, 24, 'of evenings in Ideal', { fs: 15.5, fw: 700, f: C19.ink });
 tx(s, hx + hw, 43, 'since planting, May 3 · ' + n + ' evenings', { fs: 12.5, f: C19.soft });
 if (wide) { let cx = W; [[wt + ' too wet', '#1f5a99', '#e4eef9'], [dr + ' too dry', '#b4471a', '#f6e1cf'], [nr + ' getting dry', '#a8650f', '#f4ecd3']].forEach(([t, c, bg]) => { const w = tw13(t, 12.5, 700) + 20; cx -= w; rc(s, cx, 18, w, 26, { rx: 13, f: bg }); tx(s, cx + 10, 35.5, t, { fs: 12.5, fw: 700, f: c }); cx -= 8; }); }
 const L = 0, R = wide ? 64 : 0, top = wide ? 96 : 136, bot = H - (wide ? 58 : 76), pw = W - L - R, dx = pw / n, X = i => L + dx * i + dx / 2, lo = dry - 26, hi = 104, y = q => bot - (Math.min(hi, q) - lo) / (hi - lo) * (bot - top);
 rc(s, L, y(hi), pw, y(96) - y(hi), { f: 'url(#nzWet)' }); rc(s, L, y(96), pw, y(dry + 8) - y(96), { f: 'url(#nzIdeal)' }); rc(s, L, y(dry + 8), pw, y(dry) - y(dry + 8), { f: 'url(#nzNear)' }); rc(s, L, y(dry), pw, bot - y(dry), { f: 'url(#nzDry)' });
 pa(s, 'M' + n1(L) + ' ' + n1(y(dry)) + 'H' + n1(L + pw), { s: '#9a4b12', sw: 2, cap: 'butt' });
 if (wide) { const tab = (yy, t, c, bg) => { const w = tw13(t, 11, 700) + 14; rc(s, W - R + 6, yy - 10, w, 20, { rx: 10, f: bg }); tx(s, W - R + 13, yy + 4, t, { fs: 11, fw: 700, f: c }); };
  tab((y(hi) + y(96)) / 2 + 1, 'Too wet', '#ffffff', '#1f5a99'); tab(y(rzIdeal(dry)), 'Ideal', '#ffffff', C19.green); tab(y(dry), 'Refill', '#7a3e0c', '#f3d9b0'); }
 const wkOf = dstr => { const [m, dd] = dstr.split(' '); return Math.floor(((m === 'May' ? 0 : 29) + (+dd) - 3) / 7); };
 let row = 0;
 STEERS17.forEach(q => { const w = wkOf(q.d), x0 = L + w * 7 * dx, x1 = Math.min(L + pw, x0 + 7 * dx); rc(s, x0 + 1, top, x1 - x0 - 2, bot - top, { f: C19.steer, o: .08 });
  rc(s, x0, top, 2, bot - top, { f: C19.steer, o: .5 });
  const t1 = q.t, t2 = q.r.toLowerCase();
  if (wide) { const fy = top - 40; steerMark17(s, x0 + 9, fy + 9, 6.5); tx(s, x0 + 20, fy + 13, t1, { fs: 12, fw: 700, f: C19.steer }); tx(s, x0 + 20, fy + 27, t2, { fs: 11, fw: 600, f: RC17[q.r] }); }
  else { row = 1 - row; const fy = top - 44 + (1 - row) * 20, tw1 = tw13(t1, 11, 700), past = x0 + 16 + tw1 > W; steerMark17(s, x0 + 7, fy - 4, 5.5); tx(s, past ? W : x0 + 15, fy, t1, { fs: 11, fw: 700, a: past ? 'end' : 'start', f: C19.steer }); } });
 const P = ser.map((q, i) => [X(i), y(q)]); pa(s, mono14(P), { s: '#ffffff', sw: 7, o: .9 });
 monoSeg14(P).forEach(g => { const q = (ser[g.i] + ser[g.i + 1]) / 2; pa(s, g.d, { s: RZW[rzState(q, dry)][1], sw: 3.6 }); });
 ci(s, X(n - 1), y(ser[n - 1]), 6.5, { f: RZW[rzState(ser[n - 1], dry)][1], s: '#ffffff', sw: 2.5 });
 [3 * 7 + 4, n - 2].forEach((i, k) => { const x = X(i), yy = bot - 12; pa(s, 'M' + n1(x) + ' ' + n1(yy - 11) + 'C' + n1(x + 3) + ' ' + n1(yy - 6) + ' ' + n1(x + 7) + ' ' + n1(yy - 2) + ' ' + n1(x + 7) + ' ' + n1(yy + 2) + 'C' + n1(x + 7) + ' ' + n1(yy + 6) + ' ' + n1(x + 3) + ' ' + n1(yy + 8) + ' ' + n1(x) + ' ' + n1(yy + 8) + 'C' + n1(x - 3) + ' ' + n1(yy + 8) + ' ' + n1(x - 7) + ' ' + n1(yy + 6) + ' ' + n1(x - 7) + ' ' + n1(yy + 2) + 'C' + n1(x - 7) + ' ' + n1(yy - 2) + ' ' + n1(x - 3) + ' ' + n1(yy - 6) + ' ' + n1(x) + ' ' + n1(yy - 11) + 'Z', { f: C19.amberFill, s: '#ffffff', sw: 1.4 }); if (!k) tx(s, x - 10, yy + 5, 'one-off', { fs: 11.5, fw: 700, a: 'end', f: '#7a4a0c' }); });
 const MON = [['May', 0], ['June', 29], ['July', 59]];
 MON.forEach(([m, d]) => { if (d < n && (wide || (n - 1 - d) * dx > 44)) { const x = L + d * dx; rc(s, x, bot, 1, 6, { f: '#9aa8a0' }); tx(s, x + 3, bot + 19, m, { fs: 12, fw: 700, f: C19.soft }); } });
 tx(s, X(n - 1), bot + 19, 'today', { fs: 12, fw: 700, a: 'end', f: '#16406f' });
 const src = 'From the advice log (each approved week, one-off and steer) and the bed 3 meter. May 3 to June 6 is a sample until this season is recorded.';
 if (wide) tx(s, 0, H - 10, src, { fs: 12, f: C19.mute }); else { tx(s, 0, H - 28, 'From the advice log and the bed 3 meter.', { fs: 12, f: C19.mute }); tx(s, 0, H - 10, 'May 3 to June 6: a sample.', { fs: 12, f: C19.mute }); }
 if (!wide) { let cx = 0; [[wt + ' too wet', '#1f5a99', '#e4eef9'], [dr + ' too dry', '#b4471a', '#f6e1cf'], [nr + ' getting dry', '#a8650f', '#f4ecd3']].forEach(([t, c, bg]) => { const w = tw13(t, 12, 700) + 18; rc(s, cx, 56, w, 24, { rx: 12, f: bg }); tx(s, cx + 9, 72, t, { fs: 12, fw: 700, f: c }); cx += w + 6; }); }
 s.label = z.n + ' this season: ' + pct + '% of evenings in Ideal, ' + dr + ' too dry, ' + wt + ' too wet, ' + nr + ' getting dry; ' + STEERS17.length + ' steers, 2 one-offs. ' + src;
 return s;
}
if (typeof window !== 'undefined') window.__ev = function (q) { return eval(q); };
// ==== round 19 end ====
