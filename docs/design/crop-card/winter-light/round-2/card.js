/* A drawing, not the build: a winter house tomato on the Map's one card (docs/design/screen-review/round-1), with its likely first pick.
 * light7(id) draws the card, light7(id, true) what a press on the likely days opens. Every figure is read off the planning engine. */
(() => {
  const DAY = 864e5, A = new Date(2027, 0, 1), Z = new Date(2027, 8, 1), at = d => (d - A) / (Z - A) * 100, add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
  const ic = d => `<svg class="ic" viewBox="0 0 20 20"><path d="${d}"/></svg>`, NEXT = 'M8 5l5 5-5 5', BACK = 'M12 5l-5 5 5 5', CLOSE = 'M5 5l10 10M15 5L5 15';
  const LEAF = 'M0 0C-.2-.14-.36-.52 0-1C.32-.58.2-.16 0 0Z';
  /** How strong the sun is on a day, 0 at midwinter and 1 at midsummer. */
  const sun = d => { const n = (d - A) / DAY + 1, p = 41.63 * Math.PI / 180, t = 0.409 * Math.sin(2 * Math.PI * n / 365 - 1.39), h = Math.acos(-Math.tan(p) * Math.tan(t)); return (37.6 * (1 + 0.033 * Math.cos(2 * Math.PI * n / 365)) * (h * Math.sin(p) * Math.sin(t) + Math.cos(p) * Math.cos(t) * Math.sin(h)) - 11.6) / 30.2; };

  function bedPicture(x, W, H) {
    const inches = (x.r.b.w || 3) * 12, k = H / inches, rows = [inches / 4, inches * 3 / 4]; let g = '';
    for (const y of rows) g += `<rect width="100%" y="${y * k - H * .14}" height="${H * .28}" fill="url(#w-b)"/>`;
    const plant = [0, 1, 2, 3, 4, 5, 6].map(i => `<path d="${LEAF}" transform="rotate(${i * 360 / 7})" fill="url(#w-d)"/>`).join('') + [0, 1, 2, 3, 4].map(i => `<path d="${LEAF}" transform="rotate(${26 + i * 72}) scale(.62)" fill="url(#w-p)"/>`).join('') + '<circle r=".11" fill="#c5efc6"/>';
    for (const y of rows) for (let c = 36, j = 0; c < W + 20; c += 72, j++) g += `<g transform="translate(${c} ${y * k}) rotate(${j * 13 + y * 7}) scale(${Math.min(26, H / 5)})">${plant}</g>`;
    return `<svg>${g}</svg>`;
  }
  const DEFS = `<svg width="0" height="0" style="position:absolute"><defs>
    <linearGradient id="w-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9dcc1"/><stop offset=".5" stop-color="#aad4b3"/><stop offset="1" stop-color="#b9dcc1"/></linearGradient>
    <linearGradient id="w-d" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2c7a50"/><stop offset="1" stop-color="#4f9c6d"/></linearGradient>
    <linearGradient id="w-p" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4c9a6c"/><stop offset="1" stop-color="#93d3a5"/></linearGradient>
    <linearGradient id="w-g"><stop offset="0" stop-color="#2f8355" stop-opacity="0"/><stop offset=".35" stop-color="#3d8f60" stop-opacity=".62"/><stop offset=".5" stop-color="#3d8f60" stop-opacity=".9"/><stop offset=".65" stop-color="#3d8f60" stop-opacity=".62"/><stop offset="1" stop-color="#2f8355" stop-opacity="0"/></linearGradient>
    <linearGradient id="w-r"><stop offset="0" stop-color="#c9e08c" stop-opacity="0"/><stop offset=".5" stop-color="#c9e08c" stop-opacity=".95"/><stop offset="1" stop-color="#c9e08c" stop-opacity="0"/></linearGradient>
    <linearGradient id="w-l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a7d3a6"/><stop offset="1" stop-color="#cfe7cc"/></linearGradient>
    <linearGradient id="w-c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c3dc86"/><stop offset="1" stop-color="#e0edbd"/></linearGradient>
    <linearGradient id="w-s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f7fbf2"/><stop offset="1" stop-color="#e2efe0"/></linearGradient></defs></svg>`;

  function landscape(x, L, W, H, photo) {
    const foot = H - 22, X = d => at(d) / 100 * W, Y = d => foot - 26 - sun(d) * 82;
    const ridge = (a, b, up = 0) => { let s = ''; for (let d = a; d <= b; d = add(d, 3)) s += `${s ? 'L' : 'M'}${X(d).toFixed(1)} ${(Y(d) - up).toFixed(1)}`; return s + `L${X(b).toFixed(1)} ${(Y(b) - up).toFixed(1)}`; };
    const land = (a, b) => `${ridge(a, b)}L${X(b).toFixed(1)} ${foot}L${X(a).toFixed(1)} ${foot}Z`, end = add(x.sow, 84);
    let cut = ''; for (let i = 1; i < 5; i++) cut += `<path d="${ridge(A, Z, -i * 17)}" fill="none" stroke="#fff" stroke-width="${2.6 - i * 0.45}" opacity="${0.5 - i * 0.07}"/>`;
    const mid = X(L.likely), say = (d, a, b, up) => `<span class="pin" style="left:${X(d).toFixed(1)}px;top:${(Y(d) - up).toFixed(1)}px;height:${up}px"><em><small>${a}</small><b>${b}</b></em></span>`, day = LRFUI.day;
    return `<div class="ld" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${foot}" fill="url(#w-s)"/>
      <clipPath id="w-k"><path d="${land(A, Z)}"/></clipPath><path d="${land(A, Z)}" fill="url(#w-l)"/><path d="${land(x.sow, end)}" fill="url(#w-c)"/><g clip-path="url(#w-k)">${cut}</g>
      <rect x="${X(L.from) - 9}" width="${X(L.to) - X(L.from) + 18}" y="26" height="${foot - 26}" fill="url(#w-r)"/><g clip-path="url(#w-k)"><rect x="${X(L.from) - 9}" width="${X(L.to) - X(L.from) + 18}" height="${foot}" fill="url(#w-g)"/></g></svg>
      ${say(x.sow, 'Sown', day(x.sow), 46)}${say(x.from, 'Planted', day(x.from), 56)}
      <span class="ripe" style="left:${mid.toFixed(1)}px">${photo ? `<img src="${photo}">` : ''}<b>${L.words}</b></span>
      <span class="twelve" style="left:${(X(x.sow) + X(end)) / 2}px;top:${foot - 21}px">First 12 Weeks</span>
      ${MONTHS.map((m, i) => `<span class="mo" style="left:${at(new Date(2027, i, 1))}%">${m}</span>`).join('')}</div>`;
  }

  window.light7 = (id, why) => {
    const K = LRFCardKit, e = LRFApp.state.engine, p = e.planting(id), x = K.read(p), L = LRFWinterLight.of(x), day = LRFUI.day, w = K.worth(x.p, x.r), v = e.variety(p.varietyId), photo = LRFThumbs.get(p.varietyId) || '';
    const W = innerWidth < 700 ? innerWidth - 32 : 396, H = innerHeight < 800 ? 112 : 148, days = (a, b) => Math.round((b - a) / DAY), first = x.r.first, off = first < L.from ? days(first, L.from) : 0, late = first > L.to ? days(L.to, first) : 0;
    const seg = (a, b, bg, word = '') => `<i style="left:${at(a)}%;width:${at(b) - at(a)}%;background:${bg}">${word}</i>`;
    const verdict = off ? `Your plan is ${off} days sooner than this` : late ? `Your plan is ${late} days later than this` : 'Your plan is inside these days';
    const c = document.createElement('div'); c.className = 'np-drawer-card k6 k7' + (why ? ' why' : '');
    if (!why) c.innerHTML = `${DEFS}<header class="hd">${photo ? `<img src="${photo}">` : ''}<p><b>${v.name}${ic('M6 8l4 4 4-4')}</b><small>Tomatoes, House A bed 2</small></p><button>${ic('M4 10h.01M10 10h.01M16 10h.01')}</button><button>${ic(CLOSE)}</button></header>
      <div class="pc" style="height:${H}px">${bedPicture(x, W, H)}</div>
      <div class="f3"><span><b>${x.r.rows} rows</b><small>${p.rowSp} in. apart</small></span><span><b>${p.inRow} in.</b><small>between plants</small></span><span><button>Say How Many</button><small>drip lines</small></span></div>
      <div class="yr">${MONTHS.map((m, i) => `<span class="mo" style="left:${at(new Date(2027, i, 1))}%">${m}</span>`).join('')}<div class="br">${seg(x.sow, x.from, 'linear-gradient(#eef6e4,#e3efd3)', 'Nursery')}${seg(x.from, first, 'linear-gradient(#d3ebd7,#bfe0c5)', 'Growing')}${seg(first, add(x.out, 1), 'linear-gradient(#93ca9f,#79b688)')}</div></div>
      <button class="lk"><i style="left:${at(add(L.from, -5))}%;width:${at(add(L.to, 5)) - at(add(L.from, -5))}%"></i><span><small>Likely First Pick</small><b>${L.words}</b></span>${off || late ? `<em>${off || late} days ${off ? 'later' : 'sooner'}</em>` : ''}${ic(NEXT)}</button>
      <div class="d4">${[['Sown', day(x.sow), `${(x.r.sowing.tray || {}).cells || 50}-cell`], ['Planted', day(x.from), `${Math.round(x.r.plants)} plants`], ['First Pick', day(first), `in ${days(x.from, first)} days`], ['Last Pick', day(x.out), `${x.r.harvestDays} days`]].map(([a, b, s]) => `<span><small>${a}</small><b>${b}</b><small>${s}</small></span>`).join('')}</div>
      <div class="mn"><svg class="hl" viewBox="0 0 240 56" preserveAspectRatio="none"><path d="M0 40C40 22 78 18 122 30s78 6 118-14v40H0z" fill="#c4e0c9" opacity=".6"/><path d="M0 52C50 36 96 36 140 44s66 0 100-16v28H0z" fill="#aed3b6" opacity=".6"/></svg><strong>${LRFUI.dollars(w.total)}</strong><span><b>${w.amount}</b><small>This season</small></span></div>
      <div class="ks"><button class="go">Move To Another Bed</button></div>`;
    else c.innerHTML = `${DEFS}<header class="hd"><button>${ic(BACK)}</button><p><b>Likely First Pick</b><small>${v.name}, House A bed 2</small></p><button>${ic(CLOSE)}</button></header>
      ${landscape(x, L, W, 226, photo)}
      <dl class="two"><div><dt><b>By Winter Light</b><small>${L.days} days from sowing, give or take 10</small></dt><dd>${L.words}</dd></div><div><dt><b>Your Plan</b><small>${days(x.from, first)} days from planting</small></dt><dd>${day(first)}</dd></div></dl>
      <p class="vd${off || late ? ' far' : ''}"><b>${verdict}</b><span>No date in your plan moves.</span></p>
      <p class="src">The less light a seedling gets in its first 12 weeks, the longer it takes. Worked out from full-size tomatoes in heated Connecticut houses, and not yet checked against a crop of yours.</p>`;
    document.querySelector('.np-drawer-card').replaceWith(c);
    return { high: Math.round(c.getBoundingClientRect().height), verdict, words: L.words };
  };
})();
