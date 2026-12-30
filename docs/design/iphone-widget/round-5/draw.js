/* Your day in order, on an iPhone: the job in hand over its crop's photo, the hours that set the order, and what comes after. Made-up figures; reads nothing. */
const DAYW = (() => {
  const f = v => (+v).toFixed(1), sc = k => { const x = Math.sin(k * 91.7) * 43758.5; return x - Math.floor(x); }; let id = 0;
  const lg = (n, stops, o = 'x1="0" y1="0" x2="0" y2="1"') => `<linearGradient id="${n}" ${o}>${stops.map(([p, c, a]) => `<stop offset="${p}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const UP = 6.85, DOWN = 18.25;
  /** The day as one strip of sky over the bay, dawn at the left: the sun where it is, rain where it falls, and a mark at each hour that sets the order. */
  function strip(w, h, { time: now, rain, marks = [] }, pad = 16) {
    const n = 's' + id++, A = 6, B = 19, X = q => pad + (q - A) / (B - A) * (w - 2 * pad), sea = h - 23, Y = q => sea - Math.sin(Math.PI * Math.min(1, Math.max(0, (q - UP) / (DOWN - UP)))) * (sea - 13), sx = X(now), sy = Y(now);
    const path = (a, b) => 'M' + Array.from({ length: 41 }, (_, i) => a + (b - a) * i / 40).map(q => `${f(X(q))} ${f(Y(q))}`).join('L');
    let s = `<defs>${lg(n + 'k', [[0, '#d99a5e'], [.14, '#5fa0a4'], [.34, '#3f93a4'], [.7, '#3b8c9d'], [.88, '#7f9a8c'], [1, '#d98d55']], 'x1="0" y1="0" x2="1" y2="0"')}${lg(n + 'v', [[0, '#062a36', .62], [1, '#062a36', 0]])}${lg(n + 'r', [[0, '#0b2c3a', 0], [.16, '#0b2c3a', .78], [.84, '#0b2c3a', .78], [1, '#0b2c3a', 0]], 'x1="0" y1="0" x2="1" y2="0"')}<radialGradient id="${n}g"><stop stop-color="#ffe9b5" stop-opacity=".95"/><stop offset=".3" stop-color="#ffd98d" stop-opacity=".38"/><stop offset="1" stop-color="#ffd98d" stop-opacity="0"/></radialGradient><clipPath id="${n}c"><rect width="${w}" height="${sea}"/></clipPath></defs><g clip-path="url(#${n}c)"><rect width="${w}" height="${sea}" fill="url(#${n}k)"/><rect width="${w}" height="${sea}" fill="url(#${n}v)"/><circle cx="${f(sx)}" cy="${f(sy)}" r="46" fill="url(#${n}g)"/>`;
    if (rain) { const a = X(rain[0]), b = Math.min(w + 40, X(rain[1])); s += `<rect x="${f(a - 14)}" width="${f(b - a + 28)}" height="${sea}" fill="url(#${n}r)"/>`; for (let i = 0; i < (b - a) / 2; i++) { const x = a + 1 + (i + sc(i + 3)) * 2, y = 1 + sc(i + 40) * (sea - 9), L = 6 + sc(i + 80) * 7; s += `<path d="M${f(x)} ${f(y)}l${f(-L * .26)} ${f(L)}" stroke="#e3f4f7" stroke-width="1.1" stroke-linecap="round" opacity="${f(.3 + sc(i + 9) * .5)}"/>`; } }
    s += `<path d="${path(UP, DOWN)}" fill="none" stroke="#fff" stroke-width="1.25" opacity=".4"/></g><rect y="${sea}" width="${w}" height="${h - sea}" fill="#0b3f4c"/><rect y="${sea}" width="${w}" height="1" fill="#bfe3e6" opacity=".5"/><circle cx="${f(sx)}" cy="${f(sy)}" r="6" fill="#fff0c9"/>`;
    for (const [q, say, hot] of marks) s += `<rect x="${f(X(q) - 1)}" y="${sea - 9}" width="2" height="14" rx="1" fill="${hot ? '#ffb085' : '#fff'}"/><text x="${f(q > 18 ? w - 12 : X(q))}" y="${h - 6}" text-anchor="${q > 18 ? 'end' : 'middle'}" font-size="13" font-weight="600" fill="${hot ? '#ffc3a1' : '#eaf6f7'}">${say}</text>`;
    return `<svg class="st" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${s}</svg>`;
  }
  const bar = (done, all, late) => `<i class="bar">${Array.from({ length: all }, (_, i) => `<u class="${i < done ? 'd' : i === done ? (late ? 'l' : 'n') : ''}"></u>`).join('')}</i>`;
  const pill = (by, hot) => `<em class="by${hot ? ' hot' : ''}">${by}</em>`;
  const hero = (o, z) => `<div class="hero" style="height:${z}px;background-image:linear-gradient(#04241a14 0,#04241a30 34%,#04241ad9 84%,#04241af2 100%),url(${o.pic});background-position:center,${o.at || 'center'}">${pill(o.by, o.hot)}<div><h3>${o.do}</h3><p>${o.much}${o.where ? ', ' + o.where : ''}</p><p class="why${o.hot ? ' hot' : ''}">${o.why}</p></div></div>`;
  const row = r => `<li><img src="${r.pic}"><b>${r.do}</b><em${r.hot ? ' class="hot"' : ''}>${r.by}</em></li>`;
  function large(w, h, d) {
    const top = 172, mid = 62;
    return `<div class="dw" style="width:${w}px;height:${h}px">${hero(d.now, top)}${strip(w, mid, d)}<ol>${d.next.slice(0, 3).map(row).join('')}</ol><div class="ft">${bar(d.done, d.all, d.now.hot)}<small>${d.foot || `${d.done} of ${d.all} done`}</small></div></div>`;
  }
  function medium(w, h, d) {
    return `<div class="dw md" style="width:${w}px;height:${h}px">${hero(two(d.now), h)}<div>${strip(w - 172, 58, { ...d, marks: d.marks.slice(-1) }, 14)}<ol>${d.next.slice(0, 2).map(row).join('')}</ol><div class="ft">${bar(d.done, d.all, d.now.hot)}</div></div></div>`;
  }
  const two = o => ({ ...o, much: o.much + '<br>' + o.where, where: 0 });
  const small = (w, h, d) => `<div class="dw sm" style="width:${w}px;height:${h}px">${hero({ ...two(d.now), why: '' }, h)}<div class="ft">${bar(d.done, d.all, d.now.hot)}</div></div>`;
  const CSS = `.dw{position:relative;overflow:hidden;background:linear-gradient(160deg,#0d4a34,#052a1d);color:#fff;font:450 15px/19px IS;display:flex;flex-direction:column}.dw h3,.dw p,.dw ol{margin:0;padding:0}
.hero{position:relative;background-size:cover;display:flex;flex-direction:column;justify-content:flex-end;padding:0 16px 11px;flex:none}.hero h3{font:650 25px/28px IS;letter-spacing:-.6px}.hero p{font:550 16px/21px IS;color:#eff7f0}.hero .why{font-weight:450;color:#d5e8da}.hero .why.hot{color:#ffc3a1;font-weight:600}
.by{position:absolute;left:14px;top:13px;font:650 15px/28px IS;background:#fff;color:#0a3a28;border-radius:14px;padding:0 12px}.by.hot{background:#ffb085;color:#3a1604}
.st{display:block;flex:none}.dw ol{list-style:none;flex:1;display:grid;grid-auto-rows:1fr;padding:3px 16px 0}.dw li{display:grid;grid-template-columns:32px 1fr auto;gap:11px;align-items:center}.dw li+li{box-shadow:inset 0 1px #ffffff1c}.dw li img{width:32px;height:28px;object-fit:cover;border-radius:7px;display:block}.dw li b{font:600 15px/19px IS;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dw li em{font:500 14px/19px IS;color:#bfe0cc}.dw li em.hot{color:#ffb085;font-weight:600}
.ft{display:grid;grid-template-columns:1fr auto;gap:12px;align-items:center;padding:4px 16px 12px}.ft small{font:500 13px/16px IS;color:#cfe7d8}.bar{display:flex;gap:3px;height:6px}.bar u{flex:1;border-radius:3px;background:#ffffff30}.bar .d{background:#86cfa2}.bar .n{background:#fff}.bar .l{background:#ffb085}
.md{flex-direction:row}.md .hero{width:172px;padding:0 12px 11px 14px}.md .hero h3{font:650 19px/22px IS;letter-spacing:-.4px}.md .hero p,.sm .hero p{font-size:14px;line-height:18px;text-wrap:balance}.md .hero .why{display:none}.md>div:last-child{flex:1;display:flex;flex-direction:column;min-width:0}.md ol{padding:2px 14px 0 12px}.md li{grid-template-columns:28px 1fr;gap:0 9px;grid-template-rows:auto auto;align-content:center}.md li img{grid-row:1/3;width:28px;height:30px}.md li b{font-size:14px;line-height:17px}.md li em{font-size:13px;line-height:16px}.md .ft{display:block;padding:5px 14px 12px 12px}
.sm .hero{padding:0 14px 27px}.sm .hero h3{font:650 19px/22px IS;letter-spacing:-.4px}.sm .hero p{font-size:14px;line-height:18px}.sm .ft{position:absolute;left:0;right:0;bottom:0;display:block;padding:0 14px 13px}.sm .by{left:11px;top:11px}
.lock{font:600 16px/20px IS;color:#fff;width:168px}.lock b{display:block;font:650 17px/21px IS}.lock span{display:block;font:500 15px/19px IS;opacity:.85}.lock .bar{margin-top:7px;height:5px}.lock .bar u{background:#ffffff4d}.lock .bar .d{background:#ffffffb3}.lock .bar .n{background:#fff}`;
  return { large, medium, small, strip, bar, CSS };
})();
if (typeof module !== 'undefined') module.exports = DAYW;
