window.draw6 = (o) => {
  const pic = v => LRFThumbs.get(v) || '', W = innerWidth < 700 ? innerWidth - 40 : 396, H = 148, k = H / o.W, day = s => (new Date(`2027 ${s} 12:00`) - new Date('2027 Apr 1 12:00')) / 864e5 / 244 * 100;
  const LEAF = 'M0 0C-.2-.14-.36-.52 0-1C.32-.58.2-.16 0 0Z', ic = d => `<svg class="ic" viewBox="0 0 20 20"><path d="${d}"/></svg>`;
  const plant = o.leafy ? [0, 1, 2, 3, 4, 5, 6].map(i => `<path d="${LEAF}" transform="rotate(${i * 360 / 7})" fill="url(#k-d)"/>`).join('') + [0, 1, 2, 3, 4].map(i => `<path d="${LEAF}" transform="rotate(${26 + i * 72}) scale(.62)" fill="url(#k-p)"/>`).join('') + '<circle r=".11" fill="#c5efc6"/>' : '<circle r="1" fill="#5ead6a"/><circle r=".7" fill="#8bca8c"/><circle r=".36" fill="#d2efc4"/>';
  let g = '';
  for (const r of o.rows) { const y = r.y * k, b = Math.min(10.7, 11) * k, x0 = r.x0 * W, x1 = r.x1 * W; g += `<rect x="${x0}" width="${x1 - x0}" y="${y - b / 2}" height="${b}" fill="url(#k-b)" opacity="${r.off ? .55 : 1}"/>`; }
  for (const y of o.drip) g += `<rect width="100%" y="${Math.round(y * k * 2) / 2 - 1.25}" height="2.5" fill="#0d1410"/>`;
  for (const r of o.rows) { const step = Math.max(o.inRow, o.min || 0) * k, size = o.size * k / 2; let j = 0; for (let x = r.x0 * W + step / 2; x < r.x1 * W + (r.x1 === 1 ? size : -size * .6); x += step, j++) g += `<g transform="translate(${x.toFixed(1)} ${(r.y * k).toFixed(1)}) rotate(${j * 13 + r.y * 7}) scale(${size.toFixed(2)})" opacity="${r.off ? .5 : 1}">${plant}</g>`; }
  if (o.cut) g += `<rect x="${o.cut * W - 1.5}" width="3" height="100%" fill="#fff"/>`;
  const d = document.querySelector('.np-drawer-card'), c = document.createElement('div'); c.className = 'np-drawer-card k6';
  const seg = (a, b, bg, w = '') => `<i style="left:${day(a)}%;width:${day(b) - day(a)}%;background:${bg}">${w}</i>`;
  c.innerHTML = `<header class="hd">${o.photo ? `<img src="${pic(o.photo)}">` : ''}<p><b>${o.name}${o.several ? '' : ic('M6 8l4 4 4-4')}</b><small>${o.sub}</small></p><button>${ic('M4 10h.01M10 10h.01M16 10h.01')}</button><button>${ic('M5 5l10 10M15 5L5 15')}</button></header>
  <div class="pc"><svg><defs><linearGradient id="k-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9dcc1"/><stop offset=".5" stop-color="#aad4b3"/><stop offset="1" stop-color="#b9dcc1"/></linearGradient><linearGradient id="k-d" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#2c7a50"/><stop offset="1" stop-color="#4f9c6d"/></linearGradient><linearGradient id="k-p" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#4c9a6c"/><stop offset="1" stop-color="#93d3a5"/></linearGradient></defs>${g}</svg>${(o.several || []).map(t => `<button class="tg" ${t.on ? 'data-on' : ''} style="${t.at}"><img src="${pic(t.photo)}">${t.name}</button>`).join('')}</div>
  <div class="f3">${o.facts.map(([b, s, act]) => `<span>${act ? `<button>${b}</button>` : `<b>${b}</b>`}<small>${s}</small></span>`).join('')}</div>
  <div class="yr">${['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'].map(m => `<span class="mo" style="left:${day(m + ' 1')}%">${m}</span>`).join('')}<div class="br">${seg(o.y[0], o.y[1], 'linear-gradient(#d3ebd7,#bfe0c5)', o.word)}${seg(o.y[1], o.y[2], 'linear-gradient(#93ca9f,#79b688)', '')}${o.next ? seg(o.next[0], o.next[1], 'linear-gradient(#fffffd,#f4f9f3);box-shadow:inset 0 0 0 1.5px #a9cdb4;border-radius:10px', o.next[2]) : ''}</div><u style="left:${day('Jun 25')}%"></u></div>
  <div class="d4">${o.dates.map(([a, b, s]) => `<span><small>${a}</small><b>${b}</b><small>${s}</small></span>`).join('')}</div>
  <div class="mn"><svg class="hl" viewBox="0 0 240 56" preserveAspectRatio="none"><path d="M0 40C40 22 78 18 122 30s78 6 118-14v40H0z" fill="#c4e0c9" opacity=".6"/><path d="M0 52C50 36 96 36 140 44s66 0 100-16v28H0z" fill="#aed3b6" opacity=".6"/></svg><strong>${o.money[0]}</strong><span><b>${o.money[1]}</b><small>${o.money[2]}</small></span>${o.sow ? `<div class="sw"><button>${ic('M12 5l-5 5 5 5')}</button><em>Sowing ${o.sow}</em><button>${ic('M8 5l5 5-5 5')}</button></div>` : ''}</div>
  ${o.note ? `<div class="nt"><p>${o.note[0]}</p><button>${o.note[1]}</button></div>` : ''}
  <div class="ks">${o.keys.map(([w, go]) => `<button class="${go ? 'go' : ''}">${w}</button>`).join('')}</div>`;
  d.replaceWith(c);
  return Math.round(c.getBoundingClientRect().height);
};
