// ==== round 21 begin ====
// Round 21 (Dec 19 2026): the polish. No new features, no decision reopened. His answer to the round's question: the Needs you
// numbers stay (they tie a card to its place on the map); the orange "1" seal on a badge becomes the words "one reading".
// His note at 4:32 pm: "Nearer right is bad language choice" (crop balance words, settled as Spindly · Lean · Balanced · Lush · Bullish; patch21).
const C21 = C20;
/** A text's drawn width in Instrument Sans (tw13 over-reads bold by about a tenth; used where words follow words). */
const tw21 = (t, fs, fw) => tw13(t, fs, fw) * (fw >= 700 ? .9 : .94);

// ---- the seal goes: one reading is said in words (udSay adds "· one reading"); the badge keeps its pale fill and solid edge ----
const _badge11r21 = badge11;
badge11 = function (u, H) {
 const s = _badge11r21(u, H); if (u.basis !== 'one') return s;
 const r = Math.max(5.5, H * .19);
 s.c = s.c.filter(c => !(Math.abs(+c.r - r) < .01 && c.s === '#ffffff'));
 s.t = s.t.filter(t => !(t.s === '1' && +t.fw === 800));
 return s;
};

// ---- the zone chart: day bars to scale, the % scale on chips, the right-hand column in two groups ----
const _root14r21 = root14;
root14 = function (z, W, Hf, o) {
 o = o || {}; const s = _root14r21(z, W, Hf, o); if (Hf < 120) return s;
 const row = Hf >= 230 ? 20 : 0, H = Hf - row, NOWD = o.mon ? 6 : (o.now == null ? NOW : o.now), wl = W >= 600, bags = z.kind === 'bags';
 const L = 4, Rm = W < 520 ? 74 : 90, bot = H - 70, dx = (W - L - Rm) / 14, bB = H - 24, gx = W - Rm + 10;
 // the % scale: each figure on a small white chip, so the water line never runs through it
 s.t.filter(t => /^\d+%$/.test(t.s) && Math.abs(+t.x - (L + 7)) < .6 && +t.fs === 9.5).forEach(t => {
  const w = tw21(t.s, 10, 700) + 6; rc(s, L + 4.5, +t.y - 9, w, 12, { rx: 3, f: '#ffffff', o: .88, top: true }); t.fs = wl ? 10 : 10.5; t.o = .8; });
 // the day bars: out with round 20's (a minimum height made equal minutes read as square chips)
 const isBar = r => +r.y > bot + 4 && +r.y < bB + 1 && (r.f === 'url(#rzRun)' || r.f === 'url(#rzRunF)' || r.f === '#dcefe2');
 s.r = s.r.filter(r => !isBar(r)); s.r2 = s.r2.filter(r => !isBar(r));
 const isLab = t => +t.y > bot + 4 && +t.y <= bB && (/^\d+$/.test(t.s) || t.s === 'off') && +t.x < W - Rm;
 s.t = s.t.filter(t => !isLab(t));
 const a = days28(z, { extra: o.extra, mon: o.mon }).slice(14, 28), ap = o.ap === false ? { kind: 'none' } : ap14(z, o), br = ap.kind === 'week' || ap.kind === 'oneoff';
 const minsAt = k => br && k > NOWD ? ap.b[k].mins : a[k].mins, chg = k => br && k > NOWD && ap.b[k].mins !== ap.a[k].mins;
 // to scale from zero against the zone's hard maximum a day (the top line, labelled), so a bar's height means something
 const mx = Math.max(maxDay15(z), ...a.map((p, k) => minsAt(k)), 1), mmax = mx, bh = wl ? 26 : 22, lfs = wl ? 10 : 10.5;
 rc(s, L, bB + .5, W - Rm - L - 4, 1, { f: '#d5ddd8' }); rc(s, L, bB - bh - .5, W - Rm - L - 4, 1, { f: '#e3e9e5' });
 const mT = 'max ' + Math.round(maxDay15(z)) + ' min a day', mW = tw21(mT, lfs, 600), hAt = k => minsAt(k) / mmax * bh;
 const under = side => { const ks = []; for (let k = 0; k < 14; k++) { const x0 = L + dx * k, x1 = x0 + dx; if (side === 'l' ? x0 < L + mW + 4 : x1 > W - Rm - 4 - mW - 4) ks.push(k); } return Math.max(...ks.map(hAt)); };
 const yM = bB - bh - 4, clear = side => !s.t.some(t => Math.abs(+t.y - yM) < 11 && (side === 'l' ? +t.x < L + mW + 30 : +t.x > W - Rm - mW - 34) && +t.x < W - Rm);
 const side = under('l') < bh - 13 && clear('l') ? 'l' : under('r') < bh - 13 && clear('r') ? 'r' : '';
 if (side) tx(s, side === 'l' ? L : W - Rm - 4, bB - bh - 4, mT, { fs: lfs, fw: 600, a: side === 'l' ? 'start' : 'end', f: '#8a9a90' });
 for (let k = 0; k < 14; k++) { const m = minsAt(k), x = L + dx * k + dx * .25, w3 = dx * .5, fut = k > NOWD, c = chg(k), h = m > 0 ? Math.max(2.5, m / mmax * bh) : 0;
  if (m > 0) rc(s, x, bB - h, w3, h, { rx: Math.min(w3 / 2, 3), f: c ? '#dcefe2' : fut ? 'url(#rzRunF)' : 'url(#rzRun)', s: c ? C21.green : 'none', sw: c ? 1.5 : 0 });
  const lab = m > 0 ? String(Math.round(m)) : 'off', show = wl || k === 0 || minsAt(k - 1) !== m || k === NOWD + 1;
  if (show && tw21(lab, lfs, 700) <= dx + 2) tx(s, x + w3 / 2, bB - h - 3.5, lab, { fs: lfs, fw: 700, a: 'middle', f: m > 0 ? (c ? C21.green : '#1d4f8a') : '#7d8c84' }); }
 // the right-hand column: the clock's setting, a gap, then the inches
 const G = s.t.filter(t => Math.abs(+t.x - gx) < .6 && +t.y > bot + 4 && +t.y < bB + 30);
 const isIn = t => / in( a (day|week))?$/.test(t.s) || t.s === 'a week';
 const clk = G.filter(t => !isIn(t)), inn = G.filter(isIn);
 if (clk.length && inn.length) { const ys = G.map(t => +t.y), yTop = Math.min(...ys), yEnd = Math.max(...ys), n = G.length, gap = 5, step = (yEnd - yTop) / Math.max(1, n - 1);
  // a gap between the clock's setting and the inches: the setting moves up when the column has room above it
  const above = s.t.filter(t => !G.includes(t) && +t.x >= W - Rm && +t.y < yTop && +t.y > yTop - 40).map(t => +t.y), room = !above.length || yTop - gap - Math.max(...above) >= 13;
  if (room) clk.forEach((t, i) => { t.y = n1(yTop - gap + i * step); });
  if (!wl) G.forEach(t => { if (+t.fs < 10.5) t.fs = 10.5; }); }
 // the scale's top figure gives way to the axis's name above it
 const axT = s.t.find(t => /% of usable water$/.test(t.s) && +t.x === L), t100 = s.t.find(t => t.s === '100%' && Math.abs(+t.x - (L + 7)) < .6);
 if (axT && t100 && Math.abs(+t100.y - +axT.y) < 15) { s.t = s.t.filter(t => t !== t100); s.r2 = s.r2.filter(r => !(Math.abs(+r.y - (+t100.y - 9)) < .6 && r.f === '#ffffff' && +r.h === 12)); }
 return s;
};

// ---- autopilot on a zone: the zone-card width gets the strip under the figure and the key beside it ----
function apEl21(z, W, o) {
 o = o || {}; const wide = W >= 820, mid = !wide && W >= 520;
 if (!mid) { const s = apEl20(z, W, o); return s && fixAp21(s); }
 const ap = ap14(z, o); if (!ap || ap.kind === 'none' || !ap.kind) return null;
 if (!!o.mon && z.ch === 'skip') return steerEl17(z, W, o);
 if (ap.kind === 'keep' || ap.kind === 'done') return fixAp21(apEl20(z, W, o));
 const P = 16, week = ap.kind === 'week', sz = week ? SZ15[z.id] : null, off = week ? null : OFF15[z.id];
 const aM = week ? z.last : z.now, ex = off ? off.mins : 0, bM = week ? z.now : z.now + ex, capped = week ? !!(sz && sz.capped) : !!(off && off.capped);
 const big = week ? dayT20(z, bM) : '+' + ex + ' min on Saturday', subT = week ? 'last week ' + dayT20(z, aM) : 'one extra run at 6 am, on top of ' + z.now + ' min';
 const capT = !capped ? '' : week ? 'Held at its max, ' + sz.max + ' min a day (wanted ' + Math.round(sz.raw) + ' min)' : 'Held at its max run, ' + off.cap + ' min (wanted ' + Math.round(off.raw) + ' min)';
 const end = ap.endB, lab = landT17(end, z.dry), lc = RZW[rzState(end, z.dry)][1];
 const kT = o.approved ? 'Approved · Undo' : week ? 'Approve the week · ' + ZONES.length + ' zones' : 'Approve the one-off', kw = Math.max(240, tw13(kT, 15, 700) + 40), kh = 44, kOpt = o.approved ? { dark: false, bg: C21.greenBg, fg: C21.green } : {};
 const yF = 72, yS = yF + (capT ? 62 : 44) + 28, H = yS + 26, s = S11(W, H, '');
 rc(s, .75, .75, W - 1.5, H - 1.5, { rx: 14, f: '#ffffff', s: C21.line, sw: 1.5 });
 spark16(s, P + 6, 25, 8.5, C21.green); tx(s, P + 21, 30, 'Autopilot', { fs: 16, fw: 700, f: C21.ink });
 tx(s, P + 21 + tw21('Autopilot', 16, 700) + 8, 30, '· ' + (week ? 'Monday’s week' : 'One-off · Saturday 6 am'), { fs: 12.5, f: C21.mute });
 chev19(s, P + 6, yF - 7, bM >= aM ? 'up' : 'down', chevN19(aM, bM), C21.green, 4, 2.2);
 tx(s, P + 18, yF, big, { fs: 21, fw: 700, f: C21.green }); tx(s, P, yF + 21, subT, { fs: 12.5, f: C21.mute });
 if (capT) tx(s, P, yF + 40, capT, { fs: 12.5, fw: 700, f: C21.amber });
 // the strip under the figure, the key at its right, both on the card's bottom row
 const kx = W - P - kw, ky = H - P - kh, sw = kx - 2 * P - 8, st = strip17(s, P, yS - 4, sw, rzMap17(z.dry), { words: ['Too dry', 'Ideal', 'Too wet'], wfs: 11 });
 const xd = dot17(s, st, end, yS + 1, 'solid', lc), lw = tw21(lab, 12.5, 700); tx(s, Math.min(Math.max(xd, P + lw / 2), P + sw - lw / 2), yS - 13, lab, { fs: 12.5, fw: 700, a: 'middle', f: lc });
 key16(s, kx, ky, kw, kh, kT, kOpt);
 s.label = 'Autopilot: ' + (week ? dayT20(z, bM) + ', last week ' + dayT20(z, aM) : 'one extra run on Saturday, ' + ex + ' min') + (capT ? '; ' + capT.toLowerCase() : '') + '; ' + lab.toLowerCase() + '.';
 s.ap = ap; return s;
}
/** Round 20's element, tidied: the subtitle closes up on "Autopilot"; "wanted 66" gets its unit. */
function fixAp21(s) {
 const isAp = s.t.some(t => t.s === 'Autopilot' && Math.abs(+t.x - 37) < .6);
 s.t.forEach(t => { if (isAp && /^· /.test(t.s) && +t.fs === 12.5) t.x = n1(16 + 21 + tw21('Autopilot', 16, 700) + 8); t.s = t.s.replace(/\(wanted (\d+)\)$/, '(wanted $1 min)'); });
 return s;
}
apEl16 = apEl21;

// ---- Feed on one ppm axis: a small aim gets a band you can see; the subtitle closes up; one picture, folded (option) ----
var FOLD21 = false;
function feedEl21(id, W, o) {
 o = o || {}; const fold = o.fold == null ? FOLD21 : o.fold, s = feedEl20(id, W, o); if (!s) return s;
 const v = suggView(id, null), F = v.F, AIM = FAIM[FEEDX[id].aim], wide = W >= 640, g = SUGG[id];
 s.t.forEach(t => { if (/^· at the fill/.test(t.s)) t.x = n1(37 + tw21('Autopilot', 16, 700) + 8); });
 // the aim bands: round 20 drew them to the axis, so P and Mg (40–60 ppm) were slivers. At least 9 px, centred on the aim.
 const bands = s.r.filter(r => r.f === '#d7ecdd' && +r.o === .9);
 bands.forEach(r => { const h = +r.h; if (h < 9) { r.y = n1(+r.y - (9 - h) / 2); r.h = '9'; } });
 if (!fold) return s;
 // folded: "What's in the water" comes into the chart. Under each element's aim, what the readings say about it now.
 const els = EL19.concat(Object.keys(F.after).filter(e => e === 'S' && (Math.round(F.after.S) !== Math.round(F.before.S) || F.after.S < AIM.S[0] || F.after.S > AIM.S[1])));
 const labs = s.t.filter(t => +t.fs === 10.5 && /^\d+–\d+$/.test(t.s)), base = labs.length ? +labs[0].y : 0, extra = 40;
 // push everything below the chart down to make room
 const Hold = s.H; ['r', 'r2', 'p', 'c', 't'].forEach(k => s[k].forEach(q => { const yk = k === 'c' || k === 't' ? 'y' : 'y'; if (q.y != null && +q.y > base + 6 && (wide ? false : true)) q.y = n1(+q.y + extra); }));
 const AR = { '↑': 'up', '↓': 'down', '=': 'hold', '?': 'q' };
 tx(s, (wide ? 22 : 14) + 32, base + 20, 'now', { fs: 10.5, fw: 700, a: 'end', f: C21.mute });
 labs.forEach((t, k) => { const e = els[k], cx = +t.x, a = feedArrow(id, e), now = Math.round(F.before[e]), ar = a ? a.ar : '–', col = ar === '?' ? '#b4471a' : ar === '–' ? '#7d8c84' : '#1d3f73';
  tx(s, cx, base + 20, now + ' ppm', { fs: 11, fw: 700, a: 'middle', f: C21.ink });
  const w = ar === '↑' ? 'rising' : ar === '↓' ? 'falling' : ar === '=' ? 'steady' : ar === '?' ? 'readings disagree' : 'no test';
  tx(s, cx, base + 35, w.length > 9 && !wide ? (ar === '?' ? 'disagree' : 'no test') : w, { fs: 10.5, fw: ar === '?' ? 700 : 500, a: 'middle', f: col }); });
 s.H = Hold + extra; s.vb = '0 0 ' + W + ' ' + s.H; s.r[0].h = n1(s.H - 1.5);
 if (wide) { const kids = s.t.concat(s.r, s.r2); }
 s.label += ' Under each element: its ppm now and what the readings say.';
 return s;
}
feedEl17 = feedEl21;

// ---- the farm rows: the key over the strips drawn, not typed (○ ● were a fallback font) ----
const _weekEl20r21 = weekEl20;
weekEl17 = function (zs, W, state, o) {
 const s = _weekEl20r21(zs, W, state, o), t = s.t.find(q => q.s === 'Root zone: ○ now → ● Sunday'); if (!t) return s;
 const x0 = +t.x, y = +t.y; s.t = s.t.filter(q => q !== t);
 let x = x0; tx(s, x, y, 'Root zone:', { fs: 12, fw: 700, f: C21.ink }); x += tw21('Root zone:', 12, 700) + 10;
 ci(s, x, y - 4, 4.6, { f: '#ffffff', s: C21.soft, sw: 2 }); x += 9; tx(s, x, y, 'now', { fs: 12, fw: 700, f: C21.ink }); x += tw21('now', 12, 700) + 8;
 pa(s, 'M' + n1(x) + ' ' + n1(y - 4) + 'H' + n1(x + 12), { s: C21.soft, sw: 1.6 }); head18(s, x + 17, y - 4, 0, 6, 7, C21.soft); x += 25;
 ci(s, x, y - 4, 5, { f: C21.soft, s: '#ffffff', sw: 1.5 }); x += 9; tx(s, x, y, 'Sunday', { fs: 12, fw: 700, f: C21.ink });
 return s;
};
weekEl20 = weekEl17;

// ---- a steer week's element: its subtitle clear of the title on narrow cards ----
const _steerEl17r21 = steerEl17;
steerEl17 = function (z, W, o) { const s = _steerEl17r21(z, W, o); if (W < 560) s.t.forEach(t => { if (/^· /.test(t.s)) t.x = n1(38 + tw13('This week’s steer', 16, 700) + 14); }); return s; };

// ---- the phone's Outside line: no "keep" ----
outSay15 = function (st) { const outs = ZONES.filter(z => z.kind === 'out'), more = outs.filter(z => z.now > z.last).length, less = outs.filter(z => z.now < z.last).length, same = outs.length - more - less;
 const nd = outs.filter(z => NEEDS.some(n => n.z === z.id && !(st || {})[n.id]));
 return more + ' more water, ' + less + ' less' + (same ? ', ' + same + ' no change' : '') + '. ' + (nd.length >= 3 ? nd.length + ' need you: Thursday’s rain didn’t come.' : nd.length ? nd.map(z => z.n).join(' and ') + ' need' + (nd.length === 1 ? 's' : '') + ' you.' : 'None needs you.'); };
const _mapSay15r21 = mapSay15;
mapSay15 = function (k) { return _mapSay15r21(k).replace(/ keeps: /, ': no change, ').replace(/(\d+) min × (\d+)(?! runs)/g, '$1 min × $2 runs').replace(/\bideal all week\b/, 'in Ideal all week'); };

// ---- the meter card on the phone: its scale figures at 10.5 px ----
const _meterCard20r21 = meterCard20;
meterCard20 = function (W, o) { const s = _meterCard20r21(W, o); if (W < 560) s.t.forEach(t => { if (+t.fs < 10.5) t.fs = 10.5; });
 // units close up on their figures, the subtitle on its title (tw13 over-reads bold)
 const head = s.t.find(t => +t.fs === 16 && / · bed /.test(t.s));
 s.t.forEach(t => { if (head && /^· Ecowitt/.test(t.s)) t.x = n1(40 + tw21(head.s, 16, 700) * .92 + 8);
  if (t.s === 'mS/cm' || t.s === 'F') { const b = s.t.filter(q => Math.abs(+q.y - +t.y) < .6 && +q.fs >= 24 && +q.fw === 700 && +q.x < +t.x).sort((a, c) => +c.x - +a.x)[0]; if (b) t.x = n1(+b.x + tw21(b.s, +b.fs, 700) * .92 + 4); } });
 // the histories' scale figures on white chips, clear of the lines
 const cx0 = W >= 560 ? 18 : 14;
 s.t.filter(t => Math.abs(+t.x - (cx0 + 7)) < .6 && /^\d+(\.\d)?(%|°)?$/.test(t.s)).forEach(t => { const w = tw21(t.s, +t.fs, 700) + 6; rc(s, cx0 + 4.5, +t.y - (+t.fs) + 1.5, w, +t.fs + 2, { rx: 3, f: '#ffffff', o: .88, top: true }); });
 return s; };
// ---- meters in March: dates in full ----
const dates21 = s => { s.t.forEach(t => { t.s = t.s.replace(/\bMar 14\b/g, 'March 14'); }); s.label = (s.label || '').replace(/\bMar 14\b/g, 'March 14'); return s; };
const _tankEl20r21 = tankEl20, _todoMeter20r21 = todoMeter20, _scaleSheet20r21 = scaleSheet20;
tankEl20 = (W, step, o) => { o = o || {}; const s = dates21(_tankEl20r21(W, step, o)), refill = step >= 2 ? MM18.own[1] : MM18.tbl[1], full = step >= 1 ? MM18.own[0] : MM18.tbl[0], rd = o.reading == null ? MM18.read[step] : o.reading;
 // the reading's figure moves above the water when it would sit on a mark
 const t = s.t.find(q => q.s === Math.round(rd) + '%' && +q.fw === 700 && (+q.fs === 17 || +q.fs === 14));
 if (t && (Math.abs(rd - refill) < 5 || Math.abs(rd - full) < 2)) { const wy = +t.y - (o.compact ? 18 : 22); t.y = n1(wy - 9); }
 return s; };
todoMeter20 = (W, step) => dates21(_todoMeter20r21(W, step));
scaleSheet20 = W => dates21(_scaleSheet20r21(W));
// ==== round 21 end ====
// ---- the phone's smallest words at 10.5 px: the status bar's band names, the season's scale ----
const _status14r21 = status14;
status14 = function (z, W, H, o) { const s = _status14r21(z, W, H, o); if (W < 600) s.t.forEach(t => { if (+t.fs < 10.5) t.fs = 10.5; }); return s; };
const _seasonEl20r21 = seasonEl20;
seasonEl20 = function (z, W, H) { const s = _seasonEl20r21(z, W, H), wide = W >= 700; if (!wide) s.t.forEach(t => { if (+t.fs < 10.5) t.fs = 10.5; });
 // the counts in the chart's own order, top to bottom: too wet, getting dry, too dry
 const ORD = [/too wet$/, /getting dry$/, /too dry$/], ch = s.t.filter(t => ORD.some(r => r.test(t.s)) && /^\d+ /.test(t.s));
 if (ch.length === 3) { const pr = ch.map(t => { const r = s.r.find(q => +q.x <= +t.x && +q.x + +q.w >= +t.x && +q.y <= +t.y && +q.y + +q.h >= +t.y - 4 && +q.h >= 20 && +q.h <= 28); return { t, r, k: ORD.findIndex(re => re.test(t.s)) }; });
  if (pr.every(o => o.r)) { const x0 = Math.min(...pr.map(o => +o.r.x)), x1 = Math.max(...pr.map(o => +o.r.x + +o.r.w)), gap = 8; pr.sort((a, b) => a.k - b.k);
   let x = wide ? x1 - pr.reduce((a, o) => a + +o.r.w, 0) - gap * 2 : x0; pr.forEach(o => { const dx = x - +o.r.x; o.r.x = n1(x); o.t.x = n1(+o.t.x + dx); x += +o.r.w + gap; }); } }
 // the steer flag at the right edge keeps its marker, drawn before its words
 if (!wide) s.t.filter(t => t.a === 'end' && t.f === C19.steer).forEach(t => { const x0 = +t.x - tw21(t.s, +t.fs || 11, 700) - 2; ci(s, x0 - 6, +t.y - 4, 4.5, { f: C17.steerBg, s: C17.steer, sw: 1.4 }); });
 return s; };
// ---- Needs you's grouped card: the strip's band names in full; the note clear of the last row ----
const _grpEl16r21 = grpEl16;
grpEl16 = function (q, W) {
 const s = _grpEl16r21(q, W), n = (q.zs || []).length, lastY = 42 + (n - 1) * 22;
 s.t.forEach(t => { if (t.s === 'Dry') t.s = 'Too dry'; if (t.s === 'Wet') t.s = 'Too wet'; if (/^At its max:/.test(t.s) && +t.y - lastY < 20) t.y = n1(lastY + 20); });
 if (W < 420) { const dy = 4; ['r', 'r2', 'c', 't'].forEach(k => s[k].forEach(o => { if (+o.y > lastY + 22) o.y = n1(+o.y + dy); })); s.p.forEach(p => { p.d = p.d; }); s.H += dy; s.vb = '0 0 ' + W + ' ' + s.H; }
 return s;
};
