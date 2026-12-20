// ==== round 18 begin ====
// (rounds 18 and 18b, the parts later rounds use: the straight arrow above, the ghost, the seal, pale; the meter's series; MM18)
const C18 = { ink: '#13241c', mute: '#66756d', soft: '#5d6c64', line: '#d9e2dc', green: '#15803d', greenBg: '#e3f1e7', ghost: '#9aa8a0', ghostF: '#d6dfda', amber: '#a8650f', amberF: '#f6e3bf', steer: '#6b4fa0', blue: '#1d4f8a', run: '#3f7fc0' };
var ARROW18 = 'straight';
function head18(s, x, y, ang, L, Wd, col, op) {
 const c = Math.cos(ang), sn = Math.sin(ang), P = (u, v) => n1(x + u * c - v * sn) + ' ' + n1(y + u * sn + v * c);
 const d = 'M' + P(0, 0) + 'Q' + P(-L * .45, -Wd * .13) + ' ' + P(-L, -Wd / 2) + 'Q' + P(-L * .74, -Wd * .1) + ' ' + P(-L * .64, 0) + 'Q' + P(-L * .74, Wd * .1) + ' ' + P(-L, Wd / 2) + 'Q' + P(-L * .45, Wd * .13) + ' ' + P(0, 0) + 'Z';
 pa(s, d, { f: col, s: col, sw: 1.2, o: op == null ? 1 : op });
}
function ghost18(s, P, colAt, o) {
 o = o || {}; if (P.length < 2) return; const sw = o.sw || 1.8;
 monoSeg14(P).forEach(g => pa(s, g.d, { s: colAt(g.i), sw, o: o.o || .55 }));
 const e = P[P.length - 1]; ci(s, e[0], e[1], o.r || 4.6, { f: '#ffffff', s: colAt(P.length - 2), sw: o.rsw || 1.8 });
}
function seal18(s, x, y, r, col) {
 ci(s, x, y, r, { f: col, s: '#ffffff', sw: Math.max(1.4, r * .28) });
 tx(s, x, y + r * .42, '1', { fs: Math.max(8, Math.round(r * 1.25)), fw: 800, a: 'middle', f: '#ffffff' });
}
function straight18(s, x0, x1, y, col, o) {
 o = o || {}; const sw = o.sw || 2, hl = o.hl || 9, hw = o.hw || 9, dir = x1 >= x0 ? 1 : -1;
 let xs = x0; if (o.lab) { const lfs = o.lfs || 10.5, lw = tw13(o.lab, lfs, 700); tx(s, dir > 0 ? x0 : x0 - lw, y + lfs * .36, o.lab, { fs: lfs, fw: 700, f: col }); xs = x0 + dir * (lw + 6); }
 if (Math.abs(x1 - xs) < hl + 4) return;
 const xe = x1 - dir * hl * .6;
 pa(s, 'M' + n1(xs) + ' ' + n1(y) + 'H' + n1(xe), { s: '#ffffff', sw: sw + 3.4, o: .9 }); head18(s, x1, y, dir > 0 ? 0 : Math.PI, hl + 2.6, hw + 3.4, '#ffffff', .9);
 pa(s, 'M' + n1(xs) + ' ' + n1(y) + 'H' + n1(xe), { s: col, sw });
 head18(s, x1, y, dir > 0 ? 0 : Math.PI, hl, hw, col);
}
function arrow18(s, z, W, Hf, o) {
 o = o || {}; const small = Hf < 120, row = !small && Hf >= 230 ? 20 : 0, H = Hf - row, NOWD = o.mon ? 6 : (o.now == null ? NOW : o.now), dry = z.dry;
 const L = small ? 0 : 4, Rm = small ? 0 : W < 520 ? 74 : 90, top = small ? 3 : 14, bot = H - (small ? 3 : 70), dx = (W - L - Rm) / 14, X = k => L + dx * k + dx / 2;
 const a = days28(z, { extra: o.extra, mon: o.mon }).slice(14, 28), lo = Math.max(0, Math.min(dry - 24, ...a.map(p => p.S)) - 4), hi = 104;
 const y = v => Math.min(bot, bot - (Math.min(hi, v) - lo) / (hi - lo) * (bot - top)), lvl = q => lo + (bot - q) / (bot - top) * (hi - lo);
 s.p = s.p.filter(q => !((q.da && q.da !== 'none' && /C/.test(q.d)) || (q.s === '#ffffff' && q.sw === 7 && /C/.test(q.d))));
 s.p.forEach(q => { if (q.da === '2 6' && q.s === '#ffffff') { q.da = 'none'; q.sw = 1.4; q.o = .7; } });
 [s.r, s.r2].forEach(A => A.forEach(r => { if (r.da === '3 2' && r.s === '#15803d') { r.da = 'none'; r.s = 'none'; r.sw = 0; r.f = C18.ghostF; } }));
 if (NOWD >= 13) return s;
 const ap = small || o.ap === false ? { kind: 'none' } : ap14(z, o), branch = ap.kind === 'week' || ap.kind === 'oneoff';
 const pts = arr => arr.slice(NOWD).map((p, k) => [X(NOWD + k), y(p.S)]).concat([[W - Rm - (small ? 1 : 3), y(arr[13].S)]]);
 const colOf = P => i => RZW[rzState(lvl((P[i][1] + P[Math.min(P.length - 1, i + 1)][1]) / 2), dry)][1];
 const draw = (P, col, ghost) => {
  if (ghost) { const Pg = P.slice(0, -1); ghost18(s, Pg, colOf(Pg), { sw: small ? 1.2 : 1.8, r: small ? 3 : 4.6 }); return; }
  pa(s, mono14(P), { s: '#ffffff', sw: small ? 4 : 7, o: .9 }); const c = typeof col === 'function' ? col : () => col;
  monoSeg14(P).forEach(g => pa(s, g.d, { s: c(g.i), sw: small ? 2 : 3.2, o: small ? .85 : .9 }));
 };
 if (branch) { const PA = pts(ap.a), PB = pts(ap.b); draw(PA, colOf(PA), true); draw(PB, C18.green); }
 else draw(pts(a), colOf(pts(a)));
 if (!small) straight18(s, X(NOWD) + (y(a[NOWD].S) < top + 18 ? 16 : 2), W - Rm - 4, top - 6.5, '#16406f', { lab: 'ahead', sw: 1.8, hl: 8, hw: 8 });
 if (!small) { const pills = s.t.filter(t => +t.fs === 11 && +t.fw === 700 && ['Autopilot', 'As last week', 'As approved'].includes(t.s));
  pills.forEach(t => { const r = s.r2.find(q => Math.abs(+q.x - (+t.x - 8)) < 1 && Math.abs(+q.y - (+t.y - 14)) < 1 && +q.h === 20); t.x = n1(+t.x - 20); if (r) r.x = n1(+r.x - 20); }); }
 return s;
}
const _root14r18 = root14;
root14 = function (z, W, Hf, o) { o = o || {}; return arrow18(_root14r18(z, W, Hf, o), z, W, Hf, o); };
const _rootBeds15r18 = rootBeds15;
rootBeds15 = function (z, W, H, o) {
 o = o || {}; const s = _rootBeds15r18(z, W, H, o), R = beds15(z, o), Lb = R.lead, li = R.B.indexOf(Lb), dry = Lb.refill;
 const Lm = 4, Rm = W < 520 ? 74 : 104, top = 26, bot = H - 60, dx = (W - Lm - Rm) / 14, X = k => Lm + dx * k + dx / 2;
 const all = R.S.map((a, bi) => a.map(v => bi === li ? v : onLead15(v, R.B[bi], Lb))), lo = Math.max(0, Math.min(dry - 24, ...all.flat()) - 4), hi = 104;
 const y = v => bot - (Math.min(hi, v) - lo) / (hi - lo) * (bot - top), lvl = q => lo + (bot - q) / (bot - top) * (hi - lo);
 s.p = s.p.filter(q => !(q.da && q.da !== 'none' && /C/.test(q.d)));
 s.p.forEach(q => { if (q.da === '2 6') { q.da = 'none'; q.sw = 1.4; q.o = .7; } });
 const P = all[li].slice(6).map((v, k) => [X(6 + k), y(v)]).concat([[W - Rm - 3, y(all[li][13])]]);
 const colB = i => RZW[rzState(lvl((P[i][1] + P[Math.min(P.length - 1, i + 1)][1]) / 2), dry)][1];
 monoSeg14(P).forEach(g => pa(s, g.d, { s: colB(g.i), sw: 3.2, o: .9 }));
 straight18(s, X(6) + 2, W - Rm - 4, top - 10, '#16406f', { lab: 'ahead', sw: 1.8, hl: 8, hw: 8 });
 return s;
};
const _badge11r18 = badge11;
badge11 = function (u, H) {
 const s = _badge11r18(u, H), d = s.r.find(r => r.da && r.da !== 'none');
 if (d) { d.da = 'none'; const r = Math.max(5.5, H * .19); seal18(s, +d.x + +d.w - r * .05, +d.y + r * .05, r, d.s); }
 return s;
};
const _grpEl16r18 = grpEl16;
grpEl16 = function (q, W) {
 const s = _grpEl16r18(q, W);
 s.r.forEach(r => { if (r.da === '3 2') { r.da = 'none'; r.s = 'none'; r.sw = 0; r.f = C18.amberF; } });
 s.p.forEach(p => { if (p.da === '2 3') { p.da = 'none'; p.sw = 1.4; p.o = .85; } });
 return s;
};
const _bedStrip16r18 = bedStrip16;
bedStrip16 = function (z, W, o) {
 const s = _bedStrip16r18(z, W, o);
 [s.r, s.r2].forEach(A => A.forEach(r => { if (r.da === '2.5 2') { r.da = 'none'; r.f = '#fbf1dd'; r.s = '#e2c58a'; r.sw = 1.1; } }));
 s.p.forEach(p => { if (p.da === '2 2') { p.da = 'none'; p.o = .8; } });
 return s;
};
const _bedCard16r18 = bedCard16;
bedCard16 = function (id, nw, open) { const c = _bedCard16r18(id, nw, open); c.notSetT = c.notSetT.replace(/^Dashed: lines not set/, 'Pale tags: lines not set'); return c; };
const _steerEl17r18 = steerEl17;
steerEl17 = function (z, W, o) {
 const s = _steerEl17r18(z, W, o), d = days28(z, { mon: true }).slice(14, 28), now = d[6].S, end = d[13].S;
 const wide = W >= 560, sx = wide ? (W >= 820 ? 300 : 210) : 20, sw = wide ? Math.min(380, W - sx - 200) : W - 40, sy = wide ? 52 : 84, st = strip17(S11(1, 1, ''), sx, sy, sw, rzMap17(z.dry), {});
 s.p = s.p.filter(p => !(p.da === '3 3' && p.s === C17.steer));
 const tk = s.r.filter(r => r.f === C17.steer && +r.h === 18); s.r = s.r.filter(r => !tk.includes(r)); s.r2 = s.r2.concat(tk);
 const yy = sy + 5; straight18(s, st.at(now), st.at(end), yy - 14, C17.steer, { sw: 2.2, hl: 8, hw: 8 });
 s.t.forEach(t => { if (t.f === C17.steer && /^\w{3} \d+%$/.test(t.s)) t.y = n1(+t.y - 7); });
 const dots = s.c.filter(c => Math.abs(+c.y - yy) < 1); s.c = s.c.filter(c => !dots.includes(c)).concat(dots);
 return s;
};
const MET18 = { z: 'a1', bed: 3, depth: '6 in', full: 27, refill: 17, est: true, read: '10:40 am', fs: [26, 27, 28, 29, 30, 1, 2] };
function meterSeries18() {
 const z = ZONES.find(q => q.id === MET18.z), d = days28(z).slice(14, 28), dry = z.dry, wp = (MET18.refill - MET18.full * dry / 100) / (1 - dry / 100);
 const vwc = S => wp + (MET18.full - wp) * S / 100, H = [], days = [5, 6, 7, 8, 9, 10, 11], sky = days.map(k => SKY_NOW[k]);
 const ecB = [1.58, 1.6, 1.61, 1.62, 1.66, 1.73, 1.78], runsAt = [8, 11, 14], off = sky.map(q => q === 'hot' ? 1.6 : q === 'dull' ? -1.2 : 0);
 days.forEach((k, j) => { const prev = d[k - 1].S, eve = d[k].S, mins = k < 7 ? z.last : (z.skip && z.skip.includes(k - 7) ? 0 : z.now), ir = mins / 60 * z.rate / z.taw * 100 / 3, et = z.et * ETF[sky[j]] / z.taw * 100;
  const raw = []; let v = prev; for (let h = 0; h < 24; h++) { const sun = h >= 6 && h <= 20 ? Math.sin((h - 6) / 14 * Math.PI) : 0; v += (runsAt.includes(h) && mins ? ir : 0) - et * sun / 8.9; raw.push(v); }
  const err = eve - raw[20]; raw.forEach((q, h) => { const f = Math.min(1, h / 20); const S = q + err * f;
   const ofs = off[j] + (off[Math.min(6, j + 1)] - off[j]) * h / 24, t = 64.5 + ofs + 3.8 * Math.sin((h - 10) / 24 * 2 * Math.PI), w = vwc(S), eb = ecB[j] + (ecB[Math.min(6, j + 1)] - ecB[j]) * h / 24;
   H.push({ day: j, h, S, w, ec: eb * Math.pow(w / 22, .6), t, run: runsAt.includes(h) && mins > 0 }); }); });
 const nowI = 6 * 24 + 10, cut = H.slice(0, nowI + 1);
 return { z, H: cut, now: cut[cut.length - 1], dawn: days.map((k, j) => cut.find(p => p.day === j && p.h === 5)).filter(Boolean), sky };
}
const MM18 = { tbl: [30, 15], own: [27, 17], read: [23, 27.5, 17], when: ['now · March 2', 'Mar 14 · 7 am', 'May 30 · 1 pm'] };
// ==== round 18 end ====
