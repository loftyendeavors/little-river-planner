window.eval18 = 0;
window.lay18 = (k, strength) => {
  const W = innerWidth, H = innerHeight, dpr = devicePixelRatio, el = document.querySelector('.np-behind'), mk = () => { const c = document.createElement('canvas'); c.width = W * dpr; c.height = H * dpr; return c; };
  const c = quiet(W, H, dpr, { k }), a = mk(), g = a.getContext('2d'); g.filter = `blur(${70 * dpr}px) brightness(.86) saturate(1.05)`; g.drawImage(c, -80 * dpr, -80 * dpr, c.width + 160 * dpr, c.height + 160 * dpr);
  const d = mk(), q = d.getContext('2d'); q.drawImage(c, 0, 0); const m = mk(), n = m.getContext('2d'); n.filter = `blur(${9 * dpr}px)`; n.fillStyle = 'rgba(0,0,0,.80)';
  for (const x of document.querySelectorAll('.np-map .np-head > h1,.np-map-name,.np-map-day small')) { const r = x.getBoundingClientRect(); n.fillRect((r.x - 16) * dpr, (r.y - 7) * dpr, (r.width + 32) * dpr, (r.height + 14) * dpr); }
  q.globalCompositeOperation = 'destination-out'; q.drawImage(m, 0, 0); const b = document.createElement('div'); b.append(a, d); d.style.opacity = strength; el.replaceChildren(b); window.ART18 = [a, c];
};
window.key18 = open => {
  const keys = document.querySelector('.np-map-strip:not(.np-doing) .np-keys'), plus = keys.children[1], b = plus.cloneNode(true); b.classList.add('d18key'); b.setAttribute('aria-expanded', String(open)); b.setAttribute('aria-label', 'Background');
  b.querySelector('svg').outerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3.5"/><path d="M3.4 16.2c3-4.6 5.6-4.8 8.4-1.4 2.6-3.2 5.3-3.6 8.8-.4"/><circle cx="16" cy="9" r="1.3"/></svg>'; plus.after(b); return b;
};
window.card18 = async (k, name, s) => {
  const NAMES = ['pads', 'valley', 'swell', 'terraces', 'deep', 'rich', 'fields', 'plain'], el = document.createElement('div'); el.className = 'd18';
  el.innerHTML = `<header><b>Background</b><span>${name}</span><a>All choices</a></header><div class="t"></div><div class="ends"><span>Quiet</span><span>Full</span></div><div class="row"></div>`; document.body.append(el);
  const t = el.querySelector('.t'), W = 420, H = 76, D = 2 * devicePixelRatio, pic = quiet(1300, 235, 1, { k });
  for (const f of [1, 0]) { const c = document.createElement('canvas'); c.width = W * D; c.height = H * D; const g = c.getContext('2d'); if (f) { g.filter = `blur(${40 * D}px) brightness(.86)`; g.drawImage(ART18[0], -80 * D, -80 * D, c.width + 160 * D, c.height + 160 * D); } else g.drawImage(pic, 0, 0, c.width, c.height); t.append(c); }
  t.insertAdjacentHTML('beforeend', `<i style="left:${4 + s * 92}%"></i><em class="${s > .7 ? 'l' : ''}" style="left:${4 + s * 92}%">${Math.round(s * 100)}%</em>`);
  const row = el.querySelector('.row');
  for (const n of NAMES) { const u = document.createElement('u'); if (n === k) u.className = 'on';
    if (['pads', 'valley', 'swell'].includes(n)) u.append(quiet(240, 224, 2, { k: n }));
    else { const c = THUMBS[n]; if (c) { const x = document.createElement('canvas'); x.width = 200; x.height = 200; x.getContext('2d').drawImage(c, 40, 0, 120, 120, 0, 0, 200, 200); u.append(x); } else u.style.background = 'linear-gradient(#eef4f0,#dfe9e3)'; }
    row.append(u); }
};
