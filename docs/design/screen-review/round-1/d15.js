window.draw15 = (on) => {
  const App = LRFApp, eng = App.state.engine, Say = LRFMapSay, only = window.ONLY; window.ONLY = '';
  const lay = LRFMapLay.read(eng, App.shows(eng), Say.several(eng, App.shows(eng))), say = Say.of(eng, lay), day = Math.round((new Date('2027-06-25T12:00') - new Date('2027-01-01T12:00')) / 864e5), w = say.inFront('week', day); window.ONLY = only;
  const f = document.querySelector('[data-hook="map-doing"]'), back = document.querySelector('.np-map-day').parentElement.querySelectorAll('.np-key[data-bare]'), T = LRFMapDraw.tones, C = LRFMapDraw.fill;
  f.classList.add('d15'); f.innerHTML = '';
  const el = (tag, cls, html = '') => { const d = document.createElement(tag); d.className = cls; d.innerHTML = html; f.append(d); return d; };
  const wk = el('div', 'bx wk'), p = document.createElement('p'); p.innerHTML = `<b>${w.title}</b><small>This week</small>`; wk.append(back[0].cloneNode(true), p, back[1].cloneNode(true));
  const src = r => LRFThumbs.get(r.photo.varietyId) || LRFThumbs.get(LRFThumbs.varietyOf(r.photo.cropId));
  for (const [key, quiet, said, tone] of [['first', 'Pick ', 'beds start picking', T.crop({ grown: 1 })], ['last', 'Last pick ', 'beds have their last pick', T.crop({ pick: true })], ['in', 'Plant ', 'beds to plant', T.open()]]) {
    const rows = w.rows.filter(r => r.quiet === quiet), a = rows[0].word, z = rows[rows.length - 1].word, pics = [...new Set(rows.map(src).filter(Boolean))];
    const b = el('button', 'bx jb', `<i style="background:${C(tone)}${key === 'in' ? ';outline:1.5px solid #8fc0a0;outline-offset:-1.5px' : ''}"></i><strong>${rows.length}</strong><span><b>${said}</b><small>${a === z ? a : `${a} to ${z}`}</small></span><span class="ph" style="flex:none">${pics.slice(0, 4).map(s => `<img src="${s}">`).join('')}</span>`);
    if (on === key) b.dataset.on = '';
  }
  el('button', 'bx cl', '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l12 12M16 4L4 16"/></svg>');
};
