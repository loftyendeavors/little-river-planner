// ==== round 14 autopilot and inches begin ====
const inWk = (a, i0, i1) => a.slice(i0, i1).reduce((s, p) => s + p.irr + p.rainOk, 0), useWk = (a, i0, i1) => a.slice(i0, i1).reduce((s, p) => s + p.et, 0);
/** What autopilot offers for this zone now: the week's suggestion (Monday) or a one-off (between Mondays), with both lines. */
function ap14(z, o) {
 o = o || {}; const mon = !!o.mon, base = { z, mon };
 let asO, apO, kind, q = null;
 if (mon) { if (z.now === z.last) return { ...base, kind: 'keep', say: 'Autopilot keeps ' + minsWord(z, z.now, !!z.skip) + ' this week.' }; asO = { mon: true, mins: z.last }; apO = { mon: true }; kind = 'week'; }
 else { if (o.extra) return { ...base, kind: 'done', say: 'Autopilot’s one-off is approved and drawn in.' };
  q = (typeof NEEDS !== 'undefined' ? NEEDS : []).find(n => n.z === z.id && n.kind === 'press');
  if (!q) return { ...base, kind: 'none', say: 'Autopilot has nothing to add before Monday.' }; asO = {}; apO = { extra: q.extra }; kind = 'oneoff'; }
 const a = days28(z, asO).slice(14, 28), b = days28(z, apO).slice(14, 28), NOWD = mon ? 6 : NOW, dry = z.dry;
 const endA = a[13].S, endB = b[13].S, lowA = Math.min(...a.slice(NOWD + 1).map(p => p.S)), lowB = Math.min(...b.slice(NOWD + 1).map(p => p.S));
 const wA = inWk(a, 7, 14), wB = inWk(b, 7, 14), use = useWk(b, 7, 14), addIn = wB - wA;
 const lands = v => RZW[rzState(v, dry)][0].toLowerCase(), crossA = lowA < dry, crossB = lowB < dry;
 const head = kind === 'week' ? minsWord(z, z.last, false).replace(' a day', '') + ' → ' + minsWord(z, z.now, !!z.skip) : q.p.replace('One extra run ', '+').replace(', ', ' ').replace(' min', ' min');
 const say = kind === 'week'
  ? 'Autopilot: ' + head + ' · ' + f1(wB) + ' in this week for ' + f1(use) + ' in crop use · ends Sunday ' + lands(endB) + (crossA && !crossB ? ' (as last week it would go too dry)' : '')
  : 'Autopilot one-off: ' + q.p.replace('One extra run ', '').replace(/^(\w+), /, '$1 ') + ' (+' + f1(addIn) + ' in) · ' + (crossB ? 'still under the refill point' : 'stays above the refill point to Sunday');
 return { ...base, kind, a, b, wA, wB, use, addIn, endA, endB, crossA, crossB, q, head, say, asT: kind === 'week' ? 'As last week' : 'As approved', apT: 'Autopilot' };
}
/** A day's run in inches and the week's equivalent, for the right-hand gutter. */
function inchesOf(z, mins) { const runs = z.kind === 'bags' ? (z.runs || 1) : 1, d = mins / 60 * z.rate, days = 7 - (z.skip ? z.skip.length : 0); return { day: d, week: d * days, dayT: f1(d) + ' in a day', weekT: '≈ ' + f1(d * days) + ' in a week' }; }
let rzSayBase = rzSay;
rzSay = function (z, o) { o = o || {}; const y = rzSayBase(z, o), ap = ap14(z, o);
 if (ap && ap.kind === 'oneoff' && y.st !== 'full') y.act = 'Approve the one-off'; else if (ap && ap.kind === 'week') y.act = 'Approve the week';
 return y; };
const _root14a = root14;
root14 = function (z, W, Hf, o) {
 o = o || {}; const small = Hf < 120, row = Hf >= 230 ? 20 : 0, H = Hf - row, s = _root14a(z, W, H, { ...o, deed: o.deed });
 if (small) return s;
 s.vb = '0 0 ' + W + ' ' + Hf; s.H = Hf;
 const ap = o.ap === false ? { kind: 'none' } : ap14(z, o), NOWD = o.mon ? 6 : (o.now == null ? NOW : o.now), dry = z.dry;
 const L = 4, Rm = W < 520 ? 74 : 90, top = 14, barsH = 30, bot = H - (barsH + 40), dx = (W - L - Rm) / 14, X = k => L + dx * k + dx / 2;
 const main = days28(z, { extra: o.extra, mon: o.mon }).slice(14, 28), lo = Math.max(0, Math.min(dry - 24, ...main.map(p => p.S), ...(ap.a ? ap.a.map(p => p.S) : []), ...(ap.b ? ap.b.map(p => p.S) : [])) - 4), hi = 104;
 const y = v => bot - (Math.min(hi, v) - lo) / (hi - lo) * (bot - top);
 const lastIn = inWk(main, 0, 7), lastUse = useWk(main, 0, 7), thisIn = inWk(ap.a || main, 7, 14), thisUse = useWk(main, 7, 14), wl = W >= 600, fs = wl ? 11.5 : 10.5;
 const gapC = (i, u) => Math.abs(i - u) <= TOL ? '#15803d' : (i < u ? '#b4471a' : '#1f5a99');
 s.t = s.t.filter(t => !(t.s === 'Last week' || t.s === 'This week'));
 const say = (i, u, lbl) => lbl + ' ' + f1(i) + ' in · crop ' + f1(u);
 if (row) s.t.push({ x: n1(L + dx * 3.5), y: n1(Hf - 4), s: say(lastIn, lastUse, wl ? 'Last week' : 'Last wk'), fs, fw: 700, f: gapC(lastIn, lastUse), a: 'middle', ls: '0' });
 if (row) s.t.push({ x: n1(L + dx * 10.5), y: n1(Hf - 4), s: say(thisIn, thisUse, wl ? (o.mon && (ap.kind === 'week' || ap.kind === 'keep') ? 'This week, as last' : 'This week, planned') : 'This wk'), fs, fw: 700, f: gapC(thisIn, thisUse), a: 'middle', ls: '0' });
 if (row) rc(s, L + dx * 7 - .5, Hf - 16, 1, 14, { f: '#c9d6cf' });
 const mi = z.now, inc = inchesOf(z, mi), bB = H - 24;
 s.t = s.t.filter(t => !(+t.x === +n1(W - Rm + 10) && (t.s === 'a day' || t.s === 'a run')));
 tx(s, W - Rm + 10, bB + 6, inc.dayT, { fs: 10.5, f: T13.mute }); tx(s, W - Rm + 10, bB + 19, inc.weekT, { fs: 10.5, fw: 700, f: '#1d4f8a' });
 if (ap.kind === 'week' || ap.kind === 'oneoff') {
  const tail = arr => [[X(NOWD), y(arr[NOWD].S)]].concat(arr.slice(NOWD + 1).map((p, k) => [X(NOWD + 1 + k), y(p.S)])).concat([[W - Rm, y(arr[13].S)]]);
  s.p = s.p.filter(q => !(q.da && q.da !== 'none' && (q.sw === 3 || q.sw === 1.6) && /C/.test(q.d)));
  const TA = tail(ap.a), TB = tail(ap.b), lvl = q => lo + (bot - q) / (bot - top) * (hi - lo);
  monoSeg14(TA).forEach(g => { const v = lvl((TA[g.i][1] + TA[g.i + 1][1]) / 2); pa(s, g.d, { s: RZW[rzState(v, dry)][1], sw: 2.6, da: '5 6', o: .75 }); });
  pa(s, mono14(TB), { s: '#ffffff', sw: 7, o: .9 }); pa(s, mono14(TB), { s: '#15803d', sw: 3.6, da: '10 5' });
  const ex = W - Rm - 4, yA = TA[TA.length - 1][1], yB = TB[TB.length - 1][1], gap = Math.abs(yA - yB) < 22 ? 11 : 0, cl = v => Math.max(top + 12, Math.min(bot - 12, v));
  let yBl = cl(yB - (yB <= yA ? gap : -gap)), yAl = cl(yA + (yB <= yA ? gap : -gap)); if (Math.abs(yBl - yAl) < 22) { if (yBl <= yAl) yAl = yBl + 22; else yBl = yAl + 22; }
  const pill = (yy, t, bg, fg) => { const w = tw13(t, 11, 700) + 16; rc(s, ex - w, yy - 10, w, 20, { rx: 10, f: bg, top: true }); s.t.push({ x: n1(ex - w + 8), y: n1(yy + 4), s: t, fs: 11, fw: 700, f: fg, a: 'start', ls: '0' }); };
  if (bot - top >= 150) { pill(yBl, ap.apT, '#15803d', '#ffffff'); pill(yAl, ap.asT, '#ffffff', '#4c5e54'); }
  const mmax = Math.max(...main.map(p => p.mins), ...ap.b.map(p => p.mins), 1), bB2 = H - 24;
  for (let k = NOWD + 1; k < 14; k++) { const dA = ap.a[k].mins, dB = ap.b[k].mins; if (dA === dB) continue;
   const x = L + dx * k + dx * .22, w3 = dx * .56, hA = dA / mmax * barsH, hB = dB / mmax * barsH;
   rc(s, x - 1.5, bB2 - Math.max(hA, hB) - 1.5, w3 + 3, Math.abs(hB - hA) + 3, { rx: 5, f: dB > dA ? '#e3f1e7' : 'none', s: '#15803d', sw: 2, da: dB > dA ? 'none' : '3 2', top: true });
   s.t.push({ x: n1(x + w3 / 2), y: n1(bB2 - Math.max(hA, hB) - 6), s: (dB > dA ? '+' : '−') + Math.abs(dB - dA), fs: 10, fw: 700, f: '#15803d', a: 'middle', ls: '0' }); }
 }
 return s;
};
rootCard14 = function (z, W, H, o) {
 o = o || {}; const say = rzSay(z, o), ap = ap14(z, o), wide = W >= 600, hasAp = ap.kind === 'week' || ap.kind === 'oneoff';
 const showAp = wide && ap.kind !== 'none', s = S11(W, H, '');
 const sent0 = say.s + (say.leftT ? ' ' + say.leftT : ''), wrap0 = !wide && tw13(sent0, 13.5, 400) > W ? 18 : 0; let wrap = 0;
 const ro = o.readout === false ? 0 : (wide ? 74 : 96 + wrap0) + (showAp ? 24 : 0);
 if (ro) { const fs = wide ? 28 : 23; ci(s, 8, fs * .62, 6, { f: say.c }); ci(s, 8, fs * .62, 9, { f: 'none', s: say.c, sw: 1.5 });
  tx(s, 24, fs * .95, say.t, { fs, fw: 700, f: say.c });
  const pw2 = tw13(say.act, wide ? 13 : 11.5, 700) + 22, px = 24 + tw13(say.t, fs, 700) + 14; rc(s, px, fs * .95 - (wide ? 19 : 16), pw2, wide ? 26 : 22, { rx: 13, f: say.st === 'opt' ? '#e3f1e7' : say.c });
  tx(s, px + 11, fs * .95 - 1.5, say.act, { fs: wide ? 13 : 11.5, fw: 700, f: say.st === 'opt' ? '#15803d' : '#fff' });
  const sent = say.s + (say.leftT ? ' ' + say.leftT : ''), sfs = wide ? 14 : 13.5;
  if (wide || tw13(sent, sfs, 400) <= W) tx(s, 0, fs + 22, sent, { fs: sfs, f: '#36453d' });
  else { const words = sent.split(' '); let l1 = ''; while (words.length && tw13(l1 + ' ' + words[0], sfs, 400) <= W) l1 = (l1 ? l1 + ' ' : '') + words.shift();
   tx(s, 0, fs + 22, l1, { fs: sfs, f: '#36453d' }); tx(s, 0, fs + 40, words.join(' '), { fs: sfs, f: '#36453d' }); wrap = 18; }
  const yAp = wide ? fs + 46 : 116 + wrap;
  if (showAp) { rc(s, 0, yAp - 14, 18, 18, { rx: 5, f: hasAp ? '#15803d' : '#c9d6cf' }); tx(s, 9, yAp, 'A', { fs: 11, fw: 800, a: 'middle', f: '#fff' }); tx(s, 26, yAp, ap.say, { fs: wide ? 13 : 11.5, fw: hasAp ? 700 : 400, f: hasAp ? '#15803d' : '#4c5e54' }); }
  if (wide) placeScene(s, status14(z, Math.min(380, W * .4), 40, o), W - Math.min(380, W * .4), 2);
  else placeScene(s, status14(z, W, 34, o), 0, 58 + wrap); }
 placeScene(s, root14(z, W, H - ro, ro ? { ...o, deed: false } : o), 0, ro);
 s.label = z.n + ': ' + say.t + '. ' + say.s + ' ' + ap.say;
 return s;
};
// ==== round 14 autopilot and inches end ====
