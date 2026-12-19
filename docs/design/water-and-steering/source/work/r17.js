// ==== round 17 begin ====
const C17 = { ink: '#13241c', mute: '#66756d', soft: '#5d6c64', line: '#d9e2dc', green: '#15803d', greenBg: '#e3f1e7', grey: '#b9c6be', amber: '#a8650f', amberBg: '#fbf4e4', amberLine: '#e2b866', dryB: '#f1d3b3', idealB: '#cfe8d6', wetB: '#cfe0f3', steer: '#6b4fa0', steerBg: '#efeaf7' };
const W17 = { below: 'Too dry', near: 'Getting dry', opt: 'Ideal', full: 'Too wet' };
const landT17 = (v, dry, day) => W17[rzState(v, dry)] + ' by ' + (day || 'Sunday');
function strip17(s, x, y, w, map, o) {
 o = o || {}; const h = o.h || 10, g = 3, wd = w * .3, wi = w * .55, ww = w - wd - wi, cols = o.cols || [C17.dryB, C17.idealB, C17.wetB];
 rc(s, x, y, wd - g, h, { rx: h / 2, f: cols[0], s: o.dash ? '#c8b59a' : 'none', sw: o.dash ? 1 : 0, da: o.dash ? '3 2' : 'none' });
 rc(s, x + wd, y, wi - g, h, { rx: h / 2, f: cols[1], s: o.dash ? '#9cc2a8' : 'none', sw: o.dash ? 1 : 0, da: o.dash ? '3 2' : 'none' });
 rc(s, x + wd + wi, y, ww, h, { rx: h / 2, f: cols[2], s: o.dash ? '#9db7d6' : 'none', sw: o.dash ? 1 : 0, da: o.dash ? '3 2' : 'none' });
 if (o.words) { const fs = o.wfs || 12; tx(s, x, y + h + 15, o.words[0], { fs, f: C17.mute }); tx(s, x + wd + (wi - g) / 2, y + h + 15, o.words[1], { fs, a: 'middle', f: C17.mute }); tx(s, x + w, y + h + 15, o.words[2], { fs, a: 'end', f: C17.mute }); }
 const at = v => { const p = map(v); return p < 1 ? x + (wd - g) * Math.max(0, p) : p < 2 ? x + wd + (wi - g) * (p - 1) : x + wd + wi + ww * Math.min(1, p - 2); };
 return { at, h, x, w, wd, wi, ww };
}
const rzMap17 = dry => v => v < dry ? Math.max(0, v - (dry - 30)) / 30 : v < 96 ? 1 + (v - dry) / (96 - dry) : 2 + Math.min(1, (v - 96) / 4);
function dot17(s, st, v, y, kind, col, r) {
 const x = st.at(v), rr = r || st.h * .85;
 if (kind === 'hollow') ci(s, x, y, rr * .78, { f: '#ffffff', s: col, sw: 2.2 });
 else if (kind === 'ghost') ci(s, x, y, rr * .6, { f: '#ffffff', s: '#9aa8a0', sw: 1.4 });
 else ci(s, x, y, rr, { f: col, s: '#ffffff', sw: 2.5 });
 return x;
}
function gauge17(s, x, base, bh, m, cap, capped) {
 const f = Math.min(1, m / cap), tw = 5;
 rc(s, x, base - bh, tw, bh, { rx: 2.5, f: '#e8eeea' });
 rc(s, x, base - bh * f, tw, bh * f, { rx: 2.5, f: capped ? '#c98a2a' : '#8fc4a2' });
 rc(s, x - 2, base - bh - 1, tw + 4, 2, { rx: 1, f: capped ? C17.amber : '#8a9a90' });
 tx(s, x + tw + 5, base - bh + 4, 'max ' + cap, { fs: 10.5, fw: capped ? 700 : 500, f: capped ? C17.amber : C17.mute });
}
const _apEl16r = apEl16;
apEl16 = function (z, W, o) {
 o = o || {}; const ap = ap14(z, o); if (!ap || ap.kind === 'none' || !ap.kind) return null;
 const steerWk = !!o.mon && z.ch === 'skip';
 if (steerWk) return steerEl17(z, W, o);
 if (ap.kind === 'keep' || ap.kind === 'done') return _apEl16r(z, W, o);
 const wide = W >= 820, mid = !wide && W >= 560, week = ap.kind === 'week', sz = week ? SZ15[z.id] : null, off = week ? null : OFF15[z.id], bags = z.kind === 'bags';
 const aM = week ? z.last : z.now, ex = off ? off.mins : 0, bM = week ? z.now : z.now + ex, capped = week ? !!(sz && sz.capped) : !!(off && off.capped);
 const cap0 = week ? maxDay15(z) : (off ? off.cap : z.cap), cap = z.kind === 'bags' ? cap0 / z.runs : cap0, shown = (week ? bM : ex) / (z.kind === 'bags' ? z.runs : 1);
 const H = wide ? 104 : mid ? 128 : 178, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C17.line, sw: 1.5 });
 spark16(s, 22, 25, 8.5, C17.green); tx(s, 37, 30, 'Autopilot', { fs: 16, fw: 700, f: C17.ink });
 const subT = week ? 'Monday’s week' : 'One-off · Sat 6 am';
 if (wide) tx(s, 37, 48, subT, { fs: 12, f: C17.mute }); else tx(s, 37 + tw13('Autopilot', 16, 700) + 8, 30, '· ' + subT, { fs: 12.5, f: C17.mute });
 const bx = wide ? 176 : 18, base = wide ? 80 : 104, bh = wide ? 46 : 44, bw = wide ? 30 : 28, pr = m => bags ? String(m / z.runs) : String(m), mmax = Math.max(aM, bM, 1), h = m => Math.max(6, m / mmax * bh);
 const gx = bx + bw + (wide ? 48 : 40), ax = bx + bw + 8, ay = base - Math.min(h(aM), h(bM)) / 2, al = gx - bx - bw - 16;
 rc(s, bx, base - h(aM), bw, h(aM), { rx: 7, f: C17.grey });
 tx(s, bx + bw / 2, base - h(aM) - 7, pr(aM), { fs: 14, fw: 700, a: 'middle', f: C17.mute });
 pa(s, 'M' + n1(ax) + ' ' + n1(ay) + 'H' + n1(ax + al), { s: C17.ink, sw: 2.4 }); pa(s, 'M' + n1(ax + al - 7) + ' ' + n1(ay - 6) + 'L' + n1(ax + al) + ' ' + n1(ay) + 'L' + n1(ax + al - 7) + ' ' + n1(ay + 6), { s: C17.ink, sw: 2.4 });
 if (week) rc(s, gx, base - h(bM), bw, h(bM), { rx: 7, f: capped ? '#c98a2a' : C17.green });
 else { rc(s, gx, base - h(aM), bw, h(aM), { rx: 7, f: '#cfe3d6' }); rc(s, gx, base - h(bM), bw, h(bM) - h(aM) + 7, { rx: 7, f: capped ? '#c98a2a' : C17.green }); }
 tx(s, gx + bw / 2, base - h(bM) - 7, week ? pr(bM) + ' min' : '+' + pr(ex), { fs: 16, fw: 700, a: 'middle', f: capped ? C17.amber : C17.green });
 tx(s, bx + bw / 2, base + 15, week ? 'last week' : 'as is', { fs: 11, a: 'middle', f: C17.mute }); tx(s, gx + bw / 2, base + 15, week ? (bags ? '× ' + z.runs : 'a day') : 'Saturday', { fs: 11, fw: 700, a: 'middle', f: capped ? C17.amber : C17.green });
 gauge17(s, gx + bw + 8, base, bh, shown, cap, capped);
 const end = ap.endB, kT = o.approved ? 'Approved · Undo' : week ? 'Approve the week · ' + ZONES.length + ' zones' : 'Approve the one-off', kw = tw13(kT, 15, 700) + 40, kh = 44;
 const lab = landT17(end, z.dry), lc = RZW[rzState(end, z.dry)][1], sx0 = gx + bw + 8 + 5 + 5 + tw13('max ' + cap, 10.5, 700) + 22;
 if (wide) { const sw = Math.min(300, W - kw - 46 - sx0); if (sw > 110) { const st = strip17(s, sx0, 56, sw, rzMap17(z.dry), { words: ['Too dry', 'Ideal', 'Too wet'] }); const x = dot17(s, st, end, 61, 'solid', lc); tx(s, Math.min(Math.max(x, sx0 + tw13(lab, 12.5, 700) / 2), sx0 + sw - tw13(lab, 12.5, 700) / 2), 48, lab, { fs: 12.5, fw: 700, a: 'middle', f: lc }); }
  key16(s, W - kw - 18, (H - kh) / 2 - 2, kw, kh, kT, o.approved ? { dark: false, bg: C17.greenBg, fg: C17.green } : {}); }
 else if (mid) { const sw = Math.min(300, W - kw - 40 - sx0); if (sw > 90) { const st = strip17(s, sx0, base - 30, sw, rzMap17(z.dry), { words: ['Too dry', 'Ideal', 'Too wet'], wfs: 11 }); const x = dot17(s, st, end, base - 25, 'solid', lc); const lw = tw13(lab, 12.5, 700); tx(s, Math.min(Math.max(x, sx0 + lw / 2), sx0 + sw - lw / 2), base - 40, lab, { fs: 12.5, fw: 700, a: 'middle', f: lc }); }
  key16(s, W - kw - 16, base - kh / 2 - 18, kw, kh, kT, o.approved ? { dark: false, bg: C17.greenBg, fg: C17.green } : {}); }
 else { const sw = W - sx0 - 16; if (sw > 60) { const st = strip17(s, sx0, base - 30, sw, rzMap17(z.dry), {}); const x = dot17(s, st, end, base - 25, 'solid', lc); const lw = tw13(lab, 12.5, 700); tx(s, Math.min(Math.max(x, sx0 + lw / 2), sx0 + sw - lw / 2), base - 40, lab, { fs: 12.5, fw: 700, a: 'middle', f: lc }); }
  key16(s, 14, H - kh - 14, W - 28, kh, kT, o.approved ? { dark: false, bg: C17.greenBg, fg: C17.green } : {}); }
 s.label = 'Autopilot: ' + (week ? aM + ' min a day last week, ' + bM + ' this week' : 'one extra run Saturday, ' + ex + ' min') + ' of a hard maximum of ' + cap + (capped ? ', held at it' : '') + '; ' + lab.toLowerCase() + '.';
 s.ap = ap; return s;
};
function steerEl17(z, W, o) {
 const d = days28(z, { mon: true }).slice(14, 28), now = d[6].S, end = d[13].S, lowI = d.slice(7).reduce((m, p, i) => p.S < d[7 + m].S ? i : m, 0), low = d[7 + lowI].S;
 const wide = W >= 560, H = wide ? 92 : 132, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#fbfaff', s: '#d9d0ea', sw: 1.5 });
 steerMark17(s, 22, 26, 9); tx(s, 38, 31, 'This week’s steer', { fs: 16, fw: 700, f: C17.ink });
 const what = (z.skip ? 'Thursday off' : 'as the walk asked');
 tx(s, wide ? 38 : 38 + tw13('This week’s steer', 16, 700) + 8, wide ? 50 : 31, wide ? what + ', chosen on the walk' : '· ' + what, { fs: 12.5, f: C17.mute });
 const sx = wide ? (W >= 820 ? 300 : 210) : 20, sw = wide ? Math.min(380, W - sx - 200) : W - 40, sy = wide ? 52 : 84, st = strip17(s, sx, sy, sw, rzMap17(z.dry), wide ? { words: ['Too dry', 'Ideal', 'Too wet'] } : {});
 const xn = st.at(now), xl = st.at(low), xe = st.at(end), yy = sy + 5;
 pa(s, 'M' + n1(xn) + ' ' + n1(yy - 11) + 'Q' + n1((xn + xl) / 2) + ' ' + n1(yy - 26) + ' ' + n1(xl) + ' ' + n1(yy - 11), { s: C17.steer, sw: 1.6, da: '3 3' });
 pa(s, 'M' + n1(xl) + ' ' + n1(yy - 11) + 'Q' + n1((xl + xe) / 2) + ' ' + n1(yy - 26) + ' ' + n1(xe) + ' ' + n1(yy - 11), { s: C17.steer, sw: 1.6, da: '3 3' });
 dot17(s, st, now, yy, 'hollow', RZW[rzState(now, z.dry)][1]);
 rc(s, xl - 2, yy - 9, 4, 18, { rx: 2, f: C17.steer });
 tx(s, xl, yy - 28, DAYS[lowI].slice(0, 3) + ' ' + Math.round(low) + '%', { fs: 11.5, fw: 700, a: 'middle', f: C17.steer });
 dot17(s, st, end, yy, 'solid', RZW[rzState(end, z.dry)][1]);
 if (wide) { tx(s, W - 18, 40, 'Autopilot sizes next week', { fs: 13, fw: 600, a: 'end', f: C17.soft }); tx(s, W - 18, 58, W >= 820 ? 'sent with Monday’s approval' : 'sent on Monday', { fs: 12, a: 'end', f: C17.mute }); }
 else tx(s, 20, H - 12, 'Autopilot sizes next week · sent with Monday’s approval', { fs: 12, f: C17.mute });
 s.label = 'This week’s steer for ' + z.n + ': ' + what + '; it dips to ' + Math.round(low) + '% on ' + DAYS[lowI] + ' and ends Sunday ' + W17[rzState(end, z.dry)].toLowerCase() + '. Autopilot sizes next week.';
 return s;
}
function steerMark17(s, x, y, r) {
 ci(s, x, y, r, { f: C17.steerBg, s: C17.steer, sw: 1.6 });
 pa(s, 'M' + n1(x - r * .45) + ' ' + n1(y + r * .45) + 'L' + n1(x + r * .5) + ' ' + n1(y - r * .5) + 'L' + n1(x + r * .05) + ' ' + n1(y + r * .05) + 'Z', { f: C17.steer });
}
const _rzSayBase17 = rzSayBase;
rzSayBase = function (z, o) { const y = _rzSayBase17(z, o); if (y.leftT && /refill point/.test(y.s)) y.leftT = y.left >= 0 ? '(' + f1(y.left).replace(/^\./, '0.') + ' in left)' : '(' + f1(-y.left).replace(/^\./, '0.') + ' in under)'; else if (y.leftT) y.leftT = y.leftT.replace(/(^|\s)\.(\d)/g, '$10.$2'); return y; };
function wkRow17(z, state) {
 const steer = z.ch === 'skip';
 if (state === 'mon') { const d = days28(z, { mon: true }).slice(14, 28), as = days28(z, { mon: true, mins: z.last }).slice(14, 28);
  const lowI = d.slice(7).reduce((m, p, i) => p.S < d[7 + m].S ? i : m, 0);
  return { z, steer, from: d[6].S, to: d[13].S, ghost: Math.abs(as[13].S - d[13].S) > 3 ? as[13].S : null, low: steer ? d[7 + lowI].S : null, lowD: DAYS[lowI],
   mins: steer ? minsWord(z, z.now, true).replace(' a day', '') : z.now === z.last ? 'keeps ' + minsWord(z, z.now, false).replace(' a day', '') : minsWord(z, z.last, false).replace(' a day', '') + ' → ' + minsWord(z, z.now, false).replace(' a day', ''), changed: z.now !== z.last && !steer, capped: !!(SZ15[z.id] && SZ15[z.id].capped) }; }
 const a = days28(z).slice(14, 28), off = OFF15[z.id];
 if (state === 'fri') return { z, steer, from: a[NOW].S, to: a[13].S, fix: off ? off.end : null, need: !!off, no: off ? NEEDNO[z.id] : null, mins: off ? '+' + (z.kind === 'bags' ? off.mins / z.runs + ' × ' + z.runs : off.mins) + ' Sat' : 'as approved', capped: !!(off && off.capped) };
 const b = off ? days28(z, { extra: { [off.day]: off.mins } }).slice(14, 28) : a;
 return { z, steer, from: b[6].S, to: b[13].S, mins: off ? 'one-off Sat' : '', landed: true };
}
function rail17(s, x, y, w, state) {
 const dx = w / 6, td = state === 'mon' ? 0 : state === 'fri' ? 4 : 6;
 pa(s, 'M' + n1(x) + ' ' + n1(y) + 'H' + n1(x + w), { s: '#d5ddd8', sw: 2 });
 pa(s, 'M' + n1(x) + ' ' + n1(y) + 'H' + n1(x + dx * td), { s: C17.ink, sw: 2 });
 DAYS.forEach((d, i) => { const cx = x + dx * i, past = i <= td;
  ci(s, cx, y, i === td ? 6 : 3.5, { f: i === td ? '#ffffff' : past ? C17.ink : '#c9d3cd', s: i === td ? C17.ink : 'none', sw: i === td ? 2.2 : 0 });
  tx(s, cx, y + 17, d[0], { fs: 11, fw: i === td ? 700 : 500, a: 'middle', f: i === td ? C17.ink : C17.mute }); });
 const mk = (i, t, c) => tx(s, x + dx * i, y - 10, t, { fs: 10.5, fw: 700, a: 'middle', f: c });
 mk(0, state === 'mon' ? 'approve' : 'approved', C17.green); if (state !== 'mon') mk(5, 'one-off', C17.amber); mk(6, 'lands', C17.soft);
}
function weekEl17(zs, W, state, o) { return null; }
const _bedStrip16r = bedStrip16;
bedStrip16 = function (z, W, o) {
 const s = _bedStrip16r(z, W, o), R = beds15(z), L = R.lead, run = Math.min(z.cap, L.want), rs = R.B.map(b => run / b.want), lo = Math.min(...rs), hi = Math.max(...rs), spread = hi / lo;
 const top = 44, base = 104, rmax = Math.max(1.3, hi) * 1.06, y = v => base - v / rmax * (base - top), bx = W - 12;
 s.t = s.t.filter(t => t.s !== 'what it needs'); tx(s, W - 92 + 12, y(1) + 4, 'its need', { fs: 11.5, fw: 700, f: C17.ink });
 if (L.want > z.cap) { const lb = R.B.indexOf(L); s.t.filter(t => t.s === (rs[lb]).toFixed(1) + '×').forEach(t => { t.f = '#ffffff'; }); }
 const out = spread > TUNE15, col = out ? C17.amber : C17.green;
 pa(s, 'M' + n1(bx - 6) + ' ' + n1(y(hi)) + 'H' + n1(bx) + 'V' + n1(y(lo)) + 'H' + n1(bx - 6), { s: col, sw: 2 });
 tx(s, W - 4, y(hi) - 8, spread.toFixed(1) + '×', { fs: 12.5, fw: 700, a: 'end', f: col });
 if (out) { pa(s, 'M' + n1(bx - 22) + ' ' + n1(y(lo * TUNE15)) + 'H' + n1(bx - 16) + 'V' + n1(y(lo)) + 'H' + n1(bx - 22), { s: '#8fc4a2', sw: 1.6, da: '2 2' }); }
 if (L.want > z.cap) { const k = R.B.indexOf(L), n = R.B.length + ((R.def.empty || []).length), all = R.B.map(b => b.bed).concat(R.def.empty || []).sort((a, b) => a - b), ci0 = all.indexOf(L.bed), cw = (W - 92) / n;
  const bw0 = Math.min(30, cw * .56); if (cw >= 60) tx(s, cw * ci0 + cw / 2 + bw0 / 2 + 4, base - (base - y(rs[k])) / 2 + 4, rs[k].toFixed(1) + '×', { fs: 11, fw: 700, f: C17.ink }); }
 return s;
};
const _bedCard16r = bedCard16;
bedCard16 = function (id, nw, open) {
 const c = _bedCard16r(id, nw, open), z = ZONES.find(q => q.id === id), R = beds15(z), L = R.lead, sp = R.spread;
 c.chip = (R.out ? 'Out of tune · ' : 'In tune · ') + sp.toFixed(1) + '×';
 if (R.out && R.fix) c.todo.t = 'Bed ' + R.low.bed + ' needs ' + Math.round(R.low.want) + ' min a day, bed ' + L.bed + ' needs ' + Math.round(L.want) + ': ' + sp.toFixed(1) + '× apart.';
 if (R.out && R.fix) c.todo.after = 'then ' + R.fix.after.toFixed(1) + '×';
 c.boldSub = (L.want > z.cap ? 'held at the hard maximum, ' + z.cap + ' min' : '') + (L.set ? '' : (L.want > z.cap ? ' · ' : '') + 'lines drawn, not set');
 return c;
};
const ppmMap17 = (lo, hi) => v => v < lo ? Math.max(0, (v - lo * .6) / (lo * .4)) : v <= hi ? 1 + (v - lo) / (hi - lo) : 2 + Math.min(1, (v - hi) / (hi * .25));
function feedEl17(id, W, o) { return null; }
function meterEl17(W, step, o) { return S11(W, 10, ''); }
const STEERS17 = [{ d: 'May 24', t: 'More fruit', r: 'Worked' }, { d: 'Jun 7', t: 'Fewer leaves', r: 'Partly' }, { d: 'Jun 14', t: 'Warmer days', r: 'No change' }, { d: 'Jun 28', t: 'Drier Thursday', r: 'Partly' }];
const RC17 = { Worked: '#166534', Partly: '#b7791f', 'No change': '#4c5e54' };
// ==== round 17 end ====
