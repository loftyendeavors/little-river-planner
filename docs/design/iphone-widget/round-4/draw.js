/* The farm on an iPhone's Home Screen. Each widget leads with what to do and by when; the figures it rests on stand under it. Made-up figures; reads nothing. */
const W4 = (() => {
  const f = v => (+v).toFixed(1), sc = k => { const x = Math.sin(k * 91.7) * 43758.5; return x - Math.floor(x); }; let id = 0;
  const lg = (n, stops, o = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${n}" ${o}>${stops.map(([p, c, a]) => `<stop offset="${p}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const line = P => P.slice(1).reduce((d, p, i) => { const a = P[i], b = P[i - 1] || a, c = P[i + 2] || p, s = (p[0] - a[0]) / 3; return d + `C${f(a[0] + s)} ${f(a[1] + (p[1] - b[1]) / 6)} ${f(p[0] - s)} ${f(p[1] - (c[1] - a[1]) / 6)} ${f(p[0])} ${f(p[1])}`; }, `M${f(P[0][0])} ${f(P[0][1])}`);
  const svg = (w, h, s) => `<svg class="bg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${s}</svg>`, txt = (x, y, s, z, o = {}) => `<text x="${f(x)}" y="${f(y)}" font-size="${z}" font-weight="${o.w || 500}" fill="${o.c || '#fff'}" text-anchor="${o.a || 'start'}">${s}</text>`;
  const waves = (w, y, h, c, o) => Array.from({ length: 6 }, (_, r) => { const yy = y + 4 + r * h / 6, L = 24 + r * 13; return Array.from({ length: Math.ceil(w / L) + 2 }, (_, i) => { const x = (i - 1) * L * 1.15 + r % 2 * L * .5 + sc(r * 17 + i) * 10, q = L * .24, k = 1 + r * .4, u = .6 + r * .25; return `<path d="M${f(x)} ${f(yy)}q${f(q / 2)} ${f(-k)} ${f(q)} 0t${f(q)} 0q${f(-q / 2)} ${f(k + u)} ${f(-q)} ${f(u * .9)}t${f(-q)} ${f(-u * .9)}Z" fill="${c}" opacity="${f(o + r * .02)}"/>`; }).join(''); }).join('');
  const clock = q => `${(Math.floor(q) + 11) % 12 + 1}${q % 1 ? ':' + String(Math.round(q % 1 * 60)).padStart(2, '0') : ''} ${q < 12 ? 'am' : 'pm'}`;

  /** The bay, and the sun's way over it from edge to edge: the day's own clock. rain: [from, to]; sea: where the water begins. */
  function bay(w, h, { now, up, down, rain, sea, top, ticks = [], grey }) {
    const n = 'b' + id++, X = q => 16 + (q - up) / (down - up) * (w - 32), Y = q => sea - Math.sin(Math.PI * Math.min(1, Math.max(0, (q - up) / (down - up)))) * (sea - top), sx = X(now), sy = Y(now), late = now > down - 2.5 || now < up + 1.5;
    const arc = (a, b) => line(Array.from({ length: 31 }, (_, i) => a + (b - a) * i / 30).map(q => [X(q), Y(q)]));
    const sky = grey ? [[0, '#24505f'], [1, '#6b939a']] : late ? [[0, '#0e4358'], [.62, '#2f8495'], [1, '#e9b36a']] : [[0, '#0d4a62'], [1, '#4ea5b1']];
    let s = `<defs>${lg(n + 's', sky)}${lg(n + 'w', [[0, late && !grey ? '#2b7482' : '#1f6b7d'], [.35, '#124d5f'], [1, '#08303e']])}${lg(n + 'r', [[0, '#0c2f3e', 0], [.22, '#0c2f3e', .62], [1, '#0c2f3e', .8]], 'x1="0" y1="0" x2="1" y2="0"')}<radialGradient id="${n}g"><stop stop-color="#ffe3a3" stop-opacity=".95"/><stop offset=".2" stop-color="#ffd27a" stop-opacity=".5"/><stop offset="1" stop-color="#ffd27a" stop-opacity="0"/></radialGradient><filter id="${n}f" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="7 3.5"/></filter><clipPath id="${n}c"><rect width="${w}" height="${sea}"/></clipPath><clipPath id="${n}d"><rect y="${sea}" width="${w}" height="${h}"/></clipPath></defs><rect width="${w}" height="${sea + 1}" fill="url(#${n}s)"/><g clip-path="url(#${n}c)"><circle cx="${f(sx)}" cy="${f(sy)}" r="96" fill="url(#${n}g)"/>`;
    s += `<g filter="url(#${n}f)" fill="#fff" opacity=".17"><ellipse cx="${w * .24}" cy="${sea - 13}" rx="60" ry="4"/><ellipse cx="${w * .62}" cy="${sea - 21}" rx="74" ry="4.5"/><ellipse cx="${w * .42}" cy="${sea - 34}" rx="40" ry="3"/></g>`;
    s += `<path d="M0 ${sea}V${sea - 3}C${w * .1} ${sea - 7} ${w * .17} ${sea - 7} ${w * .26} ${sea - 3}S${w * .4} ${sea - 1} ${w * .46} ${sea}Z" fill="#0b3a45" opacity=".75"/>`;
    if (rain) { const a = X(rain[0]), b = Math.min(w, X(rain[1])); s += `<rect x="${f(a - 22)}" width="${f(w - a + 24)}" height="${sea}" fill="url(#${n}r)"/><g filter="url(#${n}f)" fill="#0a2733" opacity=".8"><ellipse cx="${f((a + w) / 2 + 6)}" cy="${top - 12}" rx="${f((w - a) / 2)}" ry="13"/></g>`; for (let i = 0; i < (w - a) / 2.1; i++) { const x = a + 4 + (i + sc(i + 3)) * 2.1, y = top - 8 + sc(i + 40) * (sea - top - 4), L = 8 + sc(i + 80) * 11; s += `<path d="M${f(x)} ${f(y)}l${f(-L * .27)} ${f(L)}" stroke="#dff2f5" stroke-width="1.3" stroke-linecap="round" opacity="${f(.3 + sc(i + 9) * .55)}"/>`; } }
    s += `</g><path d="${arc(up, down)}" fill="none" stroke="#fff" stroke-width="1.5" opacity=".42" stroke-linecap="round"/><path d="${arc(up, now)}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><circle cx="${f(sx)}" cy="${f(sy)}" r="8.5" fill="#ffe2a0"/><rect y="${sea}" width="${w}" height="${h - sea}" fill="url(#${n}w)"/><g clip-path="url(#${n}d)">`;
    if (!rain || now < rain[0]) for (let i = 0; i < 46; i++) { const k = i / 46, y = sea + 1.5 + k * k * Math.min(44, h - sea), q = 1.5 + k * 5 * sc(i + 60), x = sx + (sc(i) - .5) * (10 + 34 * k); s += `<rect x="${f(x - q)}" y="${f(y)}" width="${f(q * 2)}" height="${f(.8 + k * .5)}" rx=".7" fill="#ffe2a0" opacity="${f(.75 * (1 - k) + .05)}"/>`; }
    s += waves(w, sea, h - sea, '#a9dde3', .1) + '</g>';
    for (const q of ticks) s += txt(X(q), sea - 5, clock(q), 13, { a: 'middle', w: 600 });
    return { s, X, Y };
  }
  const facts = a => `<div class="facts">${a.map(([v, u, k]) => `<p><b>${v}${u ? `<i>${u}</i>` : ''}</b><span>${k}</span></p>`).join('')}</div>`;

  /* 1. Outside: how long the day lets you work, and what the air is right for. */
  function outside(w, h, o) {
    const small = w < 200, b = bay(w, h, { ...o, sea: small ? 128 : 116, top: small ? 88 : 66, ticks: small ? [] : o.ticks });
    return `<div class="wg" style="width:${w}px;height:${h}px">${svg(w, h, b.s)}<div class="lead"><h3>${small ? o.short : o.act}</h3><p>${small ? o.brief : o.why}</p></div>${facts(small ? o.facts.slice(0, 2) : o.facts)}</div>`;
  }

  /* 2. Tonight: how cold, when, and which beds to cover before dark. */
  const NIGHT = { cold: [47, 46, 45, 44, 42.8, 41.6, 40.2, 38.6, 37.2, 36.3, 36, 38.2, 42], mild: [64, 62, 60, 58, 57, 56, 55, 54.4, 54, 53.6, 53.4, 54, 57] };
  function night(w, h, { v, line: L, low, act, why, brief, beds = [], labels = [] }) {
    const n = 'n' + id++, small = w < 200, T = NIGHT[v], y0 = small ? 96 : beds.length ? 116 : 84, y1 = h - 16, hi = Math.max(...T), lo = Math.min(...T, L ?? 99) - 1, X = i => i / (T.length - 1) * w, Y = q => y1 - (q - lo) / (hi - lo) * (y1 - y0), P = T.map((q, i) => [X(i), Y(q)]), d = line(P), bad = L != null && Math.min(...T) < L;
    let s = `<defs>${lg(n + 's', [[0, '#071c2b'], [.75, '#123b52'], [1, '#1e5166']])}${lg(n + 'h', [[0, '#4f93a3', .95], [1, '#173f52', .95]])}${lg(n + 'c', [[0, '#ffad78'], [1, '#c8602f']])}</defs><rect width="${w}" height="${h}" fill="url(#${n}s)"/>`;
    for (let i = 0; i < 26; i++) s += `<circle cx="${f(sc(i + 5) * w)}" cy="${f(4 + sc(i + 71) * (y0 - 8))}" r="${f(.5 + sc(i + 30) * .6)}" fill="#dff0f4" opacity="${f(.12 + sc(i + 44) * .4)}"/>`;
    s += `<path d="${d}V${h}H0Z" fill="url(#${n}h)"/>`;
    if (bad) s += `<clipPath id="${n}b"><rect y="${f(Y(L))}" width="${w}" height="${h}"/></clipPath><path clip-path="url(#${n}b)" d="${d}V0H0Z" fill="url(#${n}c)"/><path d="M0 ${f(Y(L))}H${w}" stroke="#ffd0ac" stroke-width="1.25" opacity=".7"/>`;
    s += `<path d="${d}" fill="none" stroke="#e4f5f8" stroke-width="2.25" stroke-linecap="round"/>`;
    if (!small) for (const [i, say, a] of labels) s += txt(X(i), a === 'over' ? Y(L ?? 0) - 7 : h - 7, say, 13, { a: 'middle', w: 600, c: a === 'over' ? '#ffd9bd' : '#e6f5f8' });
    return `<div class="wg" style="width:${w}px;height:${h}px">${svg(w, h, s)}${small ? `<div class="lead"><h3 class="fig" style="color:${bad ? '#ffc09a' : '#fff'}">${low}°</h3><h3 class="two">${brief[0]}</h3><p>${brief[1]}</p></div>` : `<div class="lead side"><h3 class="fig" style="color:${bad ? '#ffc09a' : '#fff'}">${low}°</h3><div><h3>${act}</h3><p>${why}</p></div></div>${beds.length ? `<div class="chips">${beds.map(b => `<p><img src="${b.pic}"><b>${b.name}</b><span>${b.where}</span></p>`).join('')}</div>` : ''}`}</div>`;
  }

  /* 3. The houses: what to do about them in a line; each with its warmth now, its day, and its soil. */
  const DAY = { a: [66, 65, 64, 64, 65, 68, 73, 78, 82, 84, 84, 83, 82, 80, 81, 82, 82, 81], b: [70, 68, 67, 66, 66, 69, 72, 75, 77, 79, 81, 82, 81, 80, 79, 78, 78, 77], g: [63, 63, 62, 62, 64, 67, 69, 73, 74, 77, 76, 78, 77, 78, 76, 75, 74, 74], hot: [66, 65, 64, 64, 65, 67, 70, 74, 77, 79, 80, 81, 83, 86, 89, 91, 93, 94] };
  function houses(w, h, { act, why, list }) {
    const n = 'h' + id++, tone = ['#5fb289', '#74c096', '#8ccda3'], c = (w - 32 - 24) / 3; let s = `<defs>${lg(n + 'g', [[0, '#175c40'], [1, '#07321f']])}</defs><rect width="${w}" height="${h}" fill="url(#${n}g)"/>`;
    list.forEach((o, i) => { let v = DAY[o.v]; for (let z = 0; z < 3; z++) v = v.map((q, j) => (j && j < v.length - 1 ? (v[j - 1] + 2 * q + v[j + 1]) / 4 : q)); const x = 16 + i * (c + 12), lo = 60, hi = 95, y0 = 122, base = h, P = v.map((q, k) => [x + k / (v.length - 1) * c, base - 8 - (q - lo) / (hi - lo) * 44]), m = n + i, col = o.hot ? '#ff9a62' : tone[i];
      s += `<defs>${lg(m, [[0, col, .62], [1, col, .04]], `gradientUnits="userSpaceOnUse" x1="0" y1="${y0}" x2="0" y2="${h}"`)}</defs><path d="${line(P)}V${h}H${f(x)}Z" fill="url(#${m})"/><path d="${line(P)}" fill="none" stroke="${col}" stroke-width="2.25" stroke-linecap="round"/><circle cx="${f(P.at(-1)[0])}" cy="${f(P.at(-1)[1])}" r="3.5" fill="${o.hot ? '#ffd0b4' : '#eafaef'}"/>`; });
    return `<div class="wg" style="width:${w}px;height:${h}px">${svg(w, h, s)}<div class="lead"><h3>${act}</h3><p>${why}</p></div><div class="hs">${list.map(o => `<p${o.hot ? ' class="hot"' : ''}><span>${o.name}</span><b>${o.t}°</b><em${o.dry ? ' class="dry"' : ''}>${o.soil}</em></p>`).join('')}</div></div>`;
  }

  /* 4. To pick: the crop to start on, how much, from where; the rest after it. */
  function pick(w, h, { left, of, act, why, first, rest, brief }) {
    const small = w < 200, bar = `<i class="bar"><u style="width:${(of - left) / of * 100}%"></u></i>`;
    if (small) return `<div class="wg pk1" style="width:${w}px;height:${h}px;background-image:linear-gradient(#06201600 26%,#062016eb 78%),url(${first.pic})"><h3>${brief[0]}</h3><p>${brief[1]}</p>${bar}</div>`;
    return `<div class="wg pk" style="width:${w}px;height:${h}px"><div class="one" style="background-image:linear-gradient(#06201600 40%,#062016e0 86%),url(${first.pic})"><b>${first.much}</b><span>${first.where}</span></div><div class="oth"><h3>${act}</h3><p>${why}</p><div>${rest.map(c => `<p><img src="${c.pic}"><b>${c.much}</b></p>`).join('')}</div>${bar}<small>${of - left} of ${of} picked</small></div></div>`;
  }

  /* 5. The day in order: what the weather allows, put against the jobs. */
  function day(w, h, o) {
    const top = 134, b = bay(w, top, { ...o, sea: 116, top: 66 });
    return `<div class="wg dy" style="width:${w}px;height:${h}px">${svg(w, top, b.s)}<div class="lead"><h3>${o.act}</h3><p>${o.why}</p></div><ol style="top:${top}px">${o.jobs.map((j, i) => `<li${i ? '' : ' class="now"'}><img src="${j.pic}"><div><b>${j.do}</b><span>${j.why}</span></div><em>${j.at}</em></li>`).join('')}</ol></div>`;
  }
  const CSS = `.wg{position:relative;overflow:hidden;color:#fff;font:450 15px/19px IS}.wg .bg{position:absolute;left:0;top:0;display:block}.wg h3,.wg p{margin:0}
.lead{position:absolute;left:16px;right:16px;top:13px}.lead h3{font:650 21px/25px IS;letter-spacing:-.45px}.lead p{color:#e2f1f2;margin-top:1px}.lead h3.fig{font:650 46px/44px IS;letter-spacing:-1.8px}.lead h3.two{font:650 17px/21px IS;letter-spacing:-.2px;margin-top:3px}.lead.side{display:flex;gap:14px;align-items:center}
.facts{position:absolute;left:16px;right:16px;bottom:9px;display:flex;justify-content:space-between;gap:12px}.facts b{display:block;font:650 17px/20px IS;letter-spacing:-.2px}.facts i{font:550 13px/20px IS;margin-left:2px}.facts span{display:block;font:500 13px/16px IS;color:#cfe8ec;white-space:nowrap}
.chips{position:absolute;left:16px;right:16px;top:66px;display:grid;grid-template-columns:1fr 1fr;gap:10px}.chips p{display:grid;grid-template-columns:42px 1fr;column-gap:9px;align-content:center}.chips img{grid-row:1/3;width:42px;height:40px;object-fit:cover;border-radius:9px}.chips b{font:600 15px/19px IS;align-self:end}.chips span{font:450 13px/17px IS;color:#cbe2ea;white-space:nowrap}
.hs{position:absolute;left:16px;right:16px;top:62px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.hs p{display:grid;grid-template-columns:auto 1fr;align-items:baseline;column-gap:7px}.hs b{font:650 27px/29px IS;letter-spacing:-.9px}.hs span{grid-column:1/3;font:600 13px/17px IS;color:#cfe9d9}.hs em{font:500 13px/17px IS;color:#cfe9d9;white-space:nowrap}.hs em.dry,.hs .hot b{color:#ffb68f}.hs em.dry{font-weight:650}
.pk{background:#f9faf5;color:#13241c;display:grid;grid-template-columns:134px 1fr}.pk .one{background-size:cover;background-position:center;color:#fff;display:flex;flex-direction:column;justify-content:flex-end;padding:0 10px 11px 14px}.one b{font:650 21px/24px IS;letter-spacing:-.4px}.one span{font:500 13px/17px IS;color:#e8f3ea}.oth{padding:12px 16px 10px 14px;display:flex;flex-direction:column}.oth h3{font:650 19px/23px IS;letter-spacing:-.35px}.oth>p{color:#46584e;font:450 14px/18px IS}.oth>div{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:auto 0 8px}.oth img{display:block;width:100%;height:40px;object-fit:cover;border-radius:9px}.oth div b{display:block;font:600 13px/17px IS;margin-top:3px;white-space:nowrap}.oth small{font:500 13px/16px IS;color:#46584e;margin-top:3px}
.bar{display:block;height:6px;border-radius:3px;background:#d5e3d8;overflow:hidden}.bar u{display:block;height:100%;border-radius:3px;background:#1f6b41}
.pk1{background-size:cover;background-position:center;display:flex;flex-direction:column;justify-content:flex-end;padding:0 14px 14px}.pk1 h3{font:650 19px/22px IS;letter-spacing:-.35px}.pk1 p{font:500 14px/18px IS;color:#e8f3ea;margin-bottom:8px}.pk1 .bar{background:#ffffff4d}.pk1 .bar u{background:#fff}
.dy{background:#f9faf5}.dy ol{position:absolute;left:0;right:0;bottom:0;margin:0;padding:4px 0 6px;list-style:none;color:#13241c;display:grid;grid-template-rows:repeat(4,1fr)}.dy li{display:grid;grid-template-columns:46px 1fr auto;gap:12px;align-items:center;padding:0 16px}.dy li+li{box-shadow:inset 0 1px #dfe8df}.dy li.now{background:#e2efe0;margin:-4px 0 0;padding-top:4px}.dy li img{display:block;width:46px;height:42px;object-fit:cover;border-radius:10px}.dy li b{display:block;font:650 16px/20px IS;letter-spacing:-.2px}.dy li span{display:block;font:450 14px/18px IS;color:#46584e}.dy li em{font:600 15px/20px IS;color:#13241c}.dy .now em{color:#1f6b41}`;
  return { outside, night, houses, pick, day, bay, CSS };
})();
if (typeof module !== 'undefined') module.exports = W4;
