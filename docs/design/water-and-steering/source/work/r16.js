// ==== round 16 begin ====
const AP16 = { ink: '#13241c', mute: '#66756d', soft: '#5d6c64', line: '#d9e2dc', green: '#15803d', greenBg: '#e3f1e7', grey: '#b9c6be', amber: '#a8650f', amberBg: '#fbf4e4', dry: '#d98a4a', ideal: '#3f9a5e', wet: '#4f86c6' };
function spark16(s, x, y, r, col) {
 const k = r * .28; pa(s, 'M' + n1(x) + ' ' + n1(y - r) + 'C' + n1(x + k) + ' ' + n1(y - k) + ' ' + n1(x + k) + ' ' + n1(y - k) + ' ' + n1(x + r) + ' ' + n1(y)
  + 'C' + n1(x + k) + ' ' + n1(y + k) + ' ' + n1(x + k) + ' ' + n1(y + k) + ' ' + n1(x) + ' ' + n1(y + r) + 'C' + n1(x - k) + ' ' + n1(y + k) + ' ' + n1(x - k) + ' ' + n1(y + k) + ' ' + n1(x - r) + ' ' + n1(y)
  + 'C' + n1(x - k) + ' ' + n1(y - k) + ' ' + n1(x - k) + ' ' + n1(y - k) + ' ' + n1(x) + ' ' + n1(y - r) + 'Z', { f: col });
 ci(s, x + r * .95, y - r * .8, r * .2, { f: col });
}
function key16(s, x, y, w, h, t, o) {
 o = o || {}; const dark = o.dark !== false, fs = o.fs || 15;
 rc(s, x, y + 3, w, h, { rx: 12, f: dark ? '#04100a' : '#c3ccc2' });
 rc(s, x, y, w, h, { rx: 12, f: o.bg || (dark ? AP16.ink : '#ffffff'), s: dark ? 'none' : 'rgba(19,36,28,.14)', sw: dark ? 0 : 1 });
 tx(s, x + w / 2, y + h / 2 + fs * .36, t, { fs, fw: 700, a: 'middle', f: o.fg || (dark ? '#ffffff' : AP16.ink) });
}
function band16(s, x, y, w, dots, o) {
 o = o || {}; const h = o.h || 10, g = 3, wd = w * .3, wi = w * .55, ww = w - wd - wi;
 rc(s, x, y, wd - g, h, { rx: h / 2, f: '#f1d3b3' }); rc(s, x + wd, y, wi - g, h, { rx: h / 2, f: '#cfe8d6' }); rc(s, x + wd + wi, y, ww, h, { rx: h / 2, f: '#cfe0f3' });
 const at = (v, dry) => { const near = dry + 8; if (v < dry) return x + (wd - g) * Math.max(0, v - (dry - 30)) / 30;
  if (v < 96) return x + wd + (wi - g) * (v - dry) / (96 - dry); return x + wd + wi + ww * Math.min(1, (v - 96) / 4); };
 (dots || []).forEach(d => { const cx = at(d.v, d.dry), st = rzState(d.v, d.dry);
  if (d.ghost) { ci(s, cx, y + h / 2, h * .55, { f: '#ffffff', s: '#9aa8a0', sw: 1.5 }); return; }
  ci(s, cx, y + h / 2, h * .85, { f: d.c || RZW[st][1], s: '#ffffff', sw: 2.5 });
  if (d.lab) tx(s, cx, y - 6, d.lab, { fs: o.lfs || 11.5, fw: 700, a: 'middle', f: d.c || RZW[st][1] }); });
 if (o.words) { const fs = 10.5, sh = w < 230; tx(s, x, y + h + 14, sh ? 'Dry' : 'Too dry', { fs, f: AP16.mute }); tx(s, x + wd + (wi - g) / 2, y + h + 14, 'Ideal', { fs, a: 'middle', f: AP16.mute }); tx(s, x + w, y + h + 14, sh ? 'Wet' : 'Too wet', { fs, a: 'end', f: AP16.mute }); }
 return at;
}
function apEl16(z, W, o) {
 o = o || {}; const ap = ap14(z, o); if (!ap || ap.kind === 'none' || !ap.kind) return null;
 const wide = W >= 820, keep = ap.kind === 'keep' || ap.kind === 'done', H = keep ? 52 : wide ? 100 : 214, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: keep ? '#f7f9f7' : '#ffffff', s: AP16.line, sw: 1.5 });
 spark16(s, 24, 27, 9, keep ? '#8a9a90' : AP16.green); tx(s, 40, 32, 'Autopilot', { fs: 16, fw: 700, f: AP16.ink });
 if (keep) {
  const t = ap.kind === 'keep' ? 'keeps ' + minsWord(z, z.now, !!z.skip) + ' this week' : 'one-off approved, drawn in';
  tx(s, 128, 32, t, { fs: 14, fw: 600, f: AP16.soft });
  if (ap.kind === 'done') { tx(s, W - 16, 32, 'Undo', { fs: 13, fw: 700, a: 'end', f: AP16.ink }); rc(s, W - 16 - tw13('Undo', 13, 700), 35, tw13('Undo', 13, 700), 1.5, { f: AP16.ink }); }
  s.label = 'Autopilot ' + t; return s;
 }
 const week = ap.kind === 'week', sz = week ? SZ15[z.id] : null, off = week ? null : OFF15[z.id];
 const aM = week ? z.last : z.now, ex = off ? off.mins : 0, bM = week ? z.now : z.now + ex, capped = week ? !!(sz && sz.capped) : !!(off && off.capped);
 tx(s, 40, 50, week ? 'Monday’s week' : 'One-off · Sat 6 am', { fs: 12, f: AP16.mute });
 const bx = wide ? 176 : 22, base = wide ? 78 : 124, bh = wide ? 44 : 46, bw = 30, mmax = Math.max(aM, bM, 1), h = m => Math.max(6, m / mmax * bh);
 const gx = bx + bw + 48, ax = bx + bw + 9, ay = base - Math.min(h(aM), h(bM)) / 2;
 rc(s, bx, base - h(aM), bw, h(aM), { rx: 7, f: AP16.grey });
 tx(s, bx + bw / 2, base - h(aM) - 7, String(aM), { fs: 14, fw: 700, a: 'middle', f: AP16.mute });
 pa(s, 'M' + n1(ax) + ' ' + n1(ay) + 'H' + n1(ax + 28), { s: AP16.ink, sw: 2.4 }); pa(s, 'M' + n1(ax + 21) + ' ' + n1(ay - 6) + 'L' + n1(ax + 28) + ' ' + n1(ay) + 'L' + n1(ax + 21) + ' ' + n1(ay + 6), { s: AP16.ink, sw: 2.4 });
 if (week) rc(s, gx, base - h(bM), bw, h(bM), { rx: 7, f: AP16.green });
 else { rc(s, gx, base - h(aM), bw, h(aM), { rx: 7, f: '#cfe3d6' }); rc(s, gx, base - h(bM), bw, h(bM) - h(aM) + 7, { rx: 7, f: AP16.green }); }
 const bT = week ? bM + ' min' : '+' + ex + ' min';
 tx(s, gx + bw / 2, base - h(bM) - 7, bT, { fs: 16, fw: 700, a: 'middle', f: AP16.green });
 tx(s, bx + bw / 2, base + 15, week ? 'last week' : 'as is', { fs: 11, a: 'middle', f: AP16.mute }); tx(s, gx + bw / 2, base + 15, week ? 'a day' : 'Saturday', { fs: 11, fw: 700, a: 'middle', f: AP16.green });
 let rx0 = gx + bw + 22;
 if (capped) { const t = 'Hard max', tw = tw13(t, 11, 700) + 14, ty = Math.max(8, base - h(bM) - 2); rc(s, gx + bw + 8, ty, tw, 20, { rx: 10, f: AP16.amberBg, s: '#e2b866', sw: 1 }); tx(s, gx + bw + 15, ty + 14, t, { fs: 11, fw: 700, f: AP16.amber }); rx0 = gx + bw + 8 + tw + 22; }
 const end = ap.endB, st = rzState(end, z.dry);
 const kT = o.approved ? 'Approved · Undo' : week ? 'Approve the week' : 'Approve the one-off', kw = tw13(kT, 15, 700) + 40, kh = 46;
 if (wide) { const sx = rx0 + 18, sw = Math.min(260, W - kw - 40 - sx); if (sw > 90) band16(s, sx, 52, sw, [{ v: end, dry: z.dry, lab: 'Sunday ' + Math.round(end) + '%' }], { words: true });
  key16(s, W - kw - 18, (H - kh) / 2 - 2, kw, kh, kT, o.approved ? { dark: false, bg: AP16.greenBg, fg: AP16.green } : {}); }
 else { const sx = Math.max(rx0 + 8, W * .5), sw = W - sx - 20; band16(s, sx, base - 26, sw, [{ v: end, dry: z.dry, lab: 'Sunday ' + Math.round(end) + '%' }], { words: true });
  key16(s, 16, H - kh - 16, W - 32, kh, kT, o.approved ? { dark: false, bg: AP16.greenBg, fg: AP16.green } : {}); }
 s.label = 'Autopilot: ' + (week ? aM + ' min a day last week, ' + bM + ' this week' : 'one extra run Saturday, ' + ex + ' min') + (capped ? ', held at the hard maximum' : '') + '; Sunday lands ' + RZW[st][0].toLowerCase() + ', ' + Math.round(end) + '%.';
 s.ap = ap; return s;
}
const _rzSay16 = rzSay;
rzSay = function (z, o) { o = o || {}; const y = _rzSay16(z, o); if (o.apEl && /^Approve/.test(y.act)) y.act = y.act === 'Approve the one-off' ? 'Water Saturday' : rzSayBase(z, o).act; return y; };
const _root14c = root14;
root14 = function (z, W, Hf, o) {
 o = o || {}; const s = _root14c(z, W, Hf, o);
 if (W < 520) s.t = s.t.filter(t => !/^[+−]\d+$/.test(t.s));
 const tabs = ['Too wet', 'Ideal', /^Refill \d+%$/].map(k => s.t.find(t => +t.fs === 11 && +t.fw === 700 && (typeof k === 'string' ? t.s === k : k.test(t.s)))).filter(Boolean);
 for (let i = tabs.length - 1; i > 0; i--) { const a = tabs[i - 1], b = tabs[i]; if (!s.t.includes(a) || +b.y - +a.y >= 22) continue;
  const pill = s.r.concat(s.r2).find(r => Math.abs(+r.x - (+a.x - 8)) < 1.5 && Math.abs(+r.y - (+a.y - 14)) < 1.5 && +r.h === 20);
  s.t = s.t.filter(t => t !== a); if (pill) { s.r = s.r.filter(r => r !== pill); s.r2 = s.r2.filter(r => r !== pill); } }
 if (!o.apEl || Hf < 120) return s;
 const pills = s.t.filter(t => +t.fs === 11 && +t.fw === 700 && ['Autopilot', 'As last week', 'As approved'].includes(t.s));
 s.t = s.t.filter(t => !pills.includes(t));
 s.r2 = s.r2.filter(r => !pills.some(t => Math.abs(+r.x - (+t.x - 8)) < 1 && Math.abs(+r.y - (+t.y - 14)) < 1 && +r.h === 20));
 return s;
};
rootCard14 = function (z, W, H, o) {
 o = o || {}; const wide = W >= 600, el = o.ap === false || o.readout === false ? null : apEl16(z, W, o), oo = { ...o, apEl: !!el }, say = rzSay(z, oo);
 const sent0 = say.s + (say.leftT ? ' ' + say.leftT : ''), sfs = wide ? 13.5 : 13, wrap0 = !wide && tw13(sent0, sfs, 400) > W ? 18 : 0; let wrap = 0;
 const ro = o.readout === false ? 0 : (wide ? 80 : 100 + wrap0), apH = el ? el.H + 14 : 0, s = S11(W, H + apH, '');
 if (ro) { const fs = wide ? 30 : 25; ci(s, 9, fs * .6, 6.5, { f: say.c }); ci(s, 9, fs * .6, 10, { f: 'none', s: say.c, sw: 1.5 });
  tx(s, 26, fs * .95, say.t, { fs, fw: 700, f: say.c });
  const pfs = wide ? 15 : 13.5, ph = wide ? 30 : 26, pw2 = tw13(say.act, pfs, 700) + 24, px = 26 + tw13(say.t, fs, 700) + 14;
  rc(s, px, fs * .95 - ph + 7, pw2, ph, { rx: ph / 2, f: say.st === 'opt' ? '#e3f1e7' : say.c });
  tx(s, px + 12, fs * .95 + 7 - ph / 2 + pfs * .36, say.act, { fs: pfs, fw: 700, f: say.st === 'opt' ? '#15803d' : '#fff' });
  const sent = sent0, sy = fs + 24;
  if (wide || tw13(sent, sfs, 400) <= W) tx(s, 0, sy, sent, { fs: sfs, f: AP16.soft });
  else { const words = sent.split(' '); let l1 = ''; while (words.length && tw13(l1 + ' ' + words[0], sfs, 400) <= W) l1 = (l1 ? l1 + ' ' : '') + words.shift();
   tx(s, 0, sy, l1, { fs: sfs, f: AP16.soft }); tx(s, 0, sy + 18, words.join(' '), { fs: sfs, f: AP16.soft }); wrap = 18; }
  if (wide) placeScene(s, status14(z, Math.min(380, W * .4), 40, o), W - Math.min(380, W * .4), 2);
  else placeScene(s, status14(z, W, 34, o), 0, 62 + wrap); }
 placeScene(s, root14(z, W, H - ro, ro ? { ...oo, deed: false } : oo), 0, ro);
 if (el) placeScene(s, el, 0, H + 14);
 s.label = z.n + ': ' + say.t + ', ' + say.act + '. ' + say.s + (el ? ' ' + el.label : '');
 return s;
};
function grpEl16(q, W) {
 const zs = q.zs || [], s = S11(W, 10, ''), ms = zs.map(z => OFF15[z.id]), n = zs.length, wideG = W >= 420;
 const mmax = Math.max(...ms.map(r => Math.max(r.raw, r.mins)), 1), gap = 6, bw = Math.min(24, ((wideG ? W * .55 : W) - gap * (n - 1)) / n), top = 30, bh = 46, base = top + bh;
 spark16(s, 9, 11, 7.5, AP16.green); tx(s, 22, 16, 'Autopilot', { fs: 14, fw: 700, f: AP16.ink });
 const capR = ms.find(r => r.capped), y = v => base - v / mmax * bh, w0 = n * (bw + gap) - gap;
 zs.forEach((z, k) => { const r = ms[k], x = k * (bw + gap);
  if (r.capped) rc(s, x, y(r.raw), bw, y(r.mins) - y(r.raw) + 2, { rx: 4, f: 'none', s: '#d9a64a', sw: 1.2, da: '3 2' });
  rc(s, x, y(r.mins), bw, base - y(r.mins), { rx: 4, f: r.capped ? '#c98a2a' : AP16.green });
  tx(s, x + bw / 2, base + 14, String(r.mins), { fs: 11, fw: 700, a: 'middle', f: r.capped ? AP16.amber : AP16.green });
  tx(s, x + bw / 2, base + 27, z.n.split(' ').map(w => w[0]).join(''), { fs: 10, a: 'middle', f: AP16.mute }); });
 if (capR) { pa(s, 'M-4 ' + n1(y(capR.cap)) + 'H' + n1(w0 + 4), { s: AP16.amber, sw: 1.2, da: '2 3' }); tx(s, w0, top - 9, 'Hard max ' + capR.cap, { fs: 11, fw: 700, a: 'end', f: AP16.amber }); }
 const lo = Math.min(...ms.map(r => r.end)), hi = Math.max(...ms.map(r => r.end)), dry = Math.max(...zs.map(z => z.dry));
 let H;
 if (wideG) { const sx = w0 + 34, sw = W - sx - 6; tx(s, sx, 16, 'Sunday', { fs: 12, fw: 700, f: AP16.soft }); span16(s, sx, 50, sw, lo, hi, dry); H = base + 34; }
 else { const sy = base + 70; tx(s, 0, sy - 22, 'Sunday', { fs: 12, fw: 700, f: AP16.soft }); span16(s, 0, sy, W, lo, hi, dry); H = sy + 30; }
 s.H = H; s.vb = '0 0 ' + W + ' ' + H;
 s.label = 'Autopilot: one extra run each, ' + ms.map((r, k) => zs[k].n + ' ' + r.mins + ' min').join(', ') + '; they land ' + Math.round(lo) + ' to ' + Math.round(hi) + '% by Sunday, ' + ms.filter(r => r.capped).length + ' held at the hard maximum.';
 return s;
}
function span16(s, x, y, w, lo, hi, dry) {
 const at = band16(s, x, y, w, [], { words: true, h: 9 }), a = at(lo, dry), b = at(hi, dry), st = rzState(lo, dry), c = RZW[st][1];
 rc(s, a - 7, y - 3.5, Math.max(14, b - a + 14), 16, { rx: 8, f: c, s: '#ffffff', sw: 2.5, top: true });
 s.t.push({ x: n1((a + b) / 2), y: n1(y - 9), s: Math.round(lo) + '–' + Math.round(hi) + '%', fs: 12, fw: 700, f: c, a: 'middle', ls: '0' });
}
const SHORT16 = { tomato: 'tom', lettuce: 'let', 'snap pea': 'pea', cucumber: 'cuke', 'bush bean': 'bean' };
function bedStrip16(z, W, o) {
 o = o || {}; const R = beds15(z), L = R.lead, run = Math.min(z.cap, L.want), H = 142, s = S11(W, H, ''), def = R.def;
 const all = R.B.map(b => ({ ...b, gap: false, r: run / b.want })); (def.empty || []).forEach(e => all.push({ bed: e, gap: true })); all.sort((a, b) => a.bed - b.bed);
 const n = all.length, Rm = 92, cw = (W - Rm) / n, bw = Math.min(30, cw * .56), top = 44, base = 104, rmax = Math.max(1.3, ...all.filter(b => !b.gap).map(b => b.r)) * 1.06, y = v => base - v / rmax * (base - top);
 rc(s, 0, y(TUNE15), W - Rm + 4, y(1) - y(TUNE15), { f: '#e8f3ec' });
 pa(s, 'M0 ' + n1(y(1)) + 'H' + n1(W - Rm + 4), { s: AP16.ink, sw: 2 });
 tx(s, W - Rm + 12, y(1) + 4, 'what it needs', { fs: 11.5, fw: 700, f: AP16.ink });
 all.forEach((b, k) => { const cx = cw * k + cw / 2, x = cx - bw / 2;
  tx(s, cx, H - 18, String(b.bed), { fs: 13, fw: 700, a: 'middle', f: b.gap ? '#a3b0a8' : AP16.ink });
  if (b.gap) { tx(s, cx, H - 4, 'empty', { fs: 10, a: 'middle', f: '#a3b0a8' }); rc(s, x, base - 3, bw, 3, { rx: 1.5, f: '#dfe6e2' }); return; }
  tx(s, cx, H - 4, SHORT16[b.c.n] || b.c.n, { fs: 10.5, a: 'middle', f: AP16.mute });
  const lead = b.bed === L.bed, out = b.r > TUNE15, hh = base - y(b.r), f = lead ? AP16.ink : out ? '#e3a64f' : '#9fcbb0';
  rc(s, x, base - hh, bw, hh, { rx: 5, f });
  if (out) tx(s, cx, base - hh + 15, b.r.toFixed(1) + '×', { fs: 11, fw: 700, a: 'middle', f: '#ffffff' });
  const lt = String(b.lines), tw = 22, ty = base - hh - 22;
  rc(s, cx - tw / 2, ty, tw, 17, { rx: 8.5, f: '#ffffff', s: b.set ? '#7d8c84' : '#b08a3a', sw: 1.3, da: b.set ? 'none' : '2.5 2', top: true });
  s.t.push({ x: n1(cx), y: n1(ty + 12.5), s: lt, fs: 11.5, fw: 700, f: b.set ? AP16.ink : '#8a6a1f', a: 'middle', ls: '0' });
  if (lead && L.want > z.cap) { const t = 'Hard max', tw2 = tw13(t, 10.5, 700) + 12, hx = cw > tw2 + bw + 10 ? cx + bw / 2 + 4 : cx - tw2 / 2, hy = cw > tw2 + bw + 10 ? ty - 1 : ty - 22; rc(s, hx, hy, tw2, 18, { rx: 9, f: AP16.amberBg, s: '#e2b866', sw: 1, top: true }); s.t.push({ x: n1(hx + 6), y: n1(hy + 13), s: t, fs: 10.5, fw: 700, f: AP16.amber, a: 'start', ls: '0' }); } });
 tx(s, 0, 13, 'What each bed gets, for what it needs', { fs: 12, fw: 700, f: AP16.soft });
 s.label = z.n + ': what each bed gets against what it needs when the valve runs ' + Math.round(run) + ' min for bed ' + L.bed + '.';
 return s;
}
function bedCard16(id, nw, open) {
 const z = ZONES.find(q => q.id === id), R = beds15(z), L = R.lead, W = nw || 640;
 const sc = rootBeds15(z, W, nw ? 230 : 260);
 const rf = sc.t.find(t => /^Refill \d+%$/.test(t.s)), td = sc.t.find(t => t.s === 'Too dry'); if (rf && td) td.y = n1(+rf.y + 20);
 const lab = sc.t.find(t => /^Set by bed /.test(t.s)); if (lab) { sc.t = sc.t.filter(t => t !== lab); sc.r = sc.r.filter(r => !(+r.y === 2 && +r.h === 20 && r.f === '#13241c')); }
 const notSet = R.B.filter(b => !b.set), outBeds = R.B.filter(b => Math.min(z.cap, L.want) / b.want > TUNE15 && b !== L);
 const bedsT = a => (a.length === 1 ? 'Bed ' : 'Beds ') + (a.length > 2 && a.every((b, i) => i === 0 || b.bed === a[i - 1].bed + 1) ? a[0].bed + '–' + a[a.length - 1].bed : a.map(b => b.bed).join(a.length === 2 ? ' and ' : ', '));
 let todo = null;
 if (R.out && R.fix) { const moved = R.B.filter((b, k) => R.fix.lines[k] !== b.lines), to = [...new Set(moved.map(b => R.fix.lines[R.B.indexOf(b)]))];
  const run = Math.min(z.cap, L.want), ob = outBeds.length ? outBeds : [R.low], rr = Math.max(...ob.map(b => run / b.want));
  todo = { t: bedsT(ob) + ' get' + (ob.length === 1 ? 's' : '') + ' ' + rr.toFixed(1) + '× the water ' + (ob.length === 1 ? 'it needs' : 'they need') + '.', chip: 'Set ' + bedsT(moved).toLowerCase() + ' to ' + to.join('/') + ' lines', after: 'then within ' + R.fix.after.toFixed(2) + '×' }; }
 const rows = R.B.map(b => ({ bed: 'Bed ' + b.bed, crop: b.what, inT: 'in ' + b.in + ', ' + b.g.st + ' · Kc ' + b.g.kc.toFixed(2), lines: b.lines + (b.set ? ' lines' : ' lines, not set'), lc: b.set ? '#13241c' : '#8a6a1f',
  want: Math.round(b.want) + ' min', wb: b === L ? 700 : 400 }));
 return { n: z.n, garden: R.def.garden, valve: R.def.valve.replace(' drawn as one valve', ' as one valve'), sc, strip: bedStrip16(z, W),
  bold: 'Set by bed ' + L.bed + ' · ' + L.c.n + ' · ' + L.lines + ' lines', boldSub: L.set ? '' : 'lines drawn, not set',
  chip: R.out ? 'Out of tune' : 'In tune', cc: R.out ? '#b4471a' : '#15803d', cbg: R.out ? '#fbf0e6' : '#e3f1e7',
  runs: R.mins + ' min a day' + (R.runs > 1 ? ' in ' + R.runs + ' runs' : ''),
  hasTodo: !!todo, todo: todo || { t: '', chip: '', after: '' },
  notSetT: notSet.length ? 'Dashed: lines not set in your plan (' + bedsT(notSet).toLowerCase() + '), drawn as shown.' : '',
  open: !!open, rows,
  basis: 'Minutes from bed ' + L.bed + ', the one that would dry out first; ' + R.runs + (R.runs > 1 ? ' runs a day from bed ' + R.rawMin.bed + ' (' + R.rawMin.c.n + ', the least readily available water, ' + f1(R.rawMin.raw) + ' in).' : ' run a day.') + ' A line is Toro 0.34 gpm per 100 ft over the bed top: 0.09 in an hour. Kc and roots from FAO-56 tables 11, 12 and 22.' };
}
spark14 = function (z, W, H, o) {
 o = o || {}; const y = rzSay(z, o), s = S11(W, H, z.n + ': ' + y.t + '. ' + y.s);
 const room = W - tw13(y.t, 17, 700) - 14, s1 = y.s.replace(' as planned', '').replace(/\.$/, ''), s2 = (y.leftT || '').replace(/\.$/, ''), side = tw13(s1, 13, 400) <= room ? s1 : tw13(s2, 13, 400) <= room ? s2 : '';
 if (o.readout !== false) { tx(s, 0, 17, y.t, { fs: 17, fw: 700, f: y.c }); if (side) tx(s, W, 17, side, { fs: 13, a: 'end', f: AP16.soft }); }
 const off = o.readout === false ? 0 : 26; placeScene(s, status14(z, W, 22, o), 0, off); placeScene(s, root14(z, W, H - off - 26, o), 0, off + 26);
 return s;
};
// ==== round 16 end ====
