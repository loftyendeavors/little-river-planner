window.draw13 = async (ids) => {
  const App = LRFApp, eng = App.state.engine, Say = LRFMapSay, Draw = LRFMapDraw;
  const lay = LRFMapLay.read(eng, App.shows(eng), Say.several(eng, App.shows(eng))), say = Say.of(eng, lay);
  const day = Math.round((new Date('2027-06-25T12:00') - new Date('2027-01-01T12:00')) / 864e5);
  const g = lay.gardens.find(g => /East Strip/.test(g.name)), beds = g.beds.slice().sort((a, b) => a.q[1] - b.q[1]).filter((b, i) => ids.includes(i));
  const SAY = { name: 'What is in it', date: 'When picking starts, or ends', next: 'The next crop and its day, or open', money: `Dollars a bed foot<br>${say.total()} this season`, use: `Share of the season<br>${say.use()} across the farm` };
  const specs = {}, keys = new Set();
  for (const [k] of Say.QUESTIONS) { const s = say.garden({ ...g, beds }, day, k, null).spec; s.thick = 22; s.sheet = [0, 0, 210, 90]; s.thick = 23; s.beds.forEach((b, i) => { b.q = [6, 6 + 27.5 * i, 198, 23]; b.number = ''; b.clash = false; }); specs[k] = s; JSON.stringify(s, (n, v) => { if (n === 'photos') v.filter(x => LRFThumbs.get(x)).forEach(x => keys.add(x)); return v; }); }
  const pics = {}; await Promise.all([...keys].map(k => new Promise(r => { const i = new Image(); i.onload = i.onerror = r; i.src = LRFThumbs.get(k); pics[k] = i; })));
  Draw.photos(k => pics[k] && pics[k].naturalWidth ? pics[k] : null); await document.fonts.load('600 13px "Instrument Sans"');
  const m = document.querySelector('.np-menu'); m.classList.add('d13');
  for (const b of m.querySelectorAll('button')) {
    const k = b.dataset.ask, c = document.createElement('canvas'); c.width = 420; c.height = 180; const x = c.getContext('2d'); x.scale(2, 2);
    Draw.dress('glass-plain'); x.save(); x.beginPath(); x.roundRect(0, 0, 210, 90, 12); x.clip(); Draw.garden(x, specs[k], { S: 1, dpr: 2, ox: 0, oy: 0 }); x.restore();
    b.querySelector('.np-sample')?.remove(); b.prepend(c); b.querySelector('small').innerHTML = SAY[k];
  }
  const o = m.parentElement.getBoundingClientRect(), a = document.querySelector('.np-map [aria-haspopup]') ; m.style.left = Math.min(1168 - o.left, o.width - 476) + 'px';
  m.querySelector('[aria-checked="true"]').insertAdjacentHTML('beforeend', '<svg class="hl" viewBox="0 0 240 60" preserveAspectRatio="none"><path d="M0 44C40 26 78 22 122 34s78 6 118-14v40H0z" fill="#fff" opacity=".1"/><path d="M0 56C50 40 96 40 140 48s66 0 100-16v28H0z" fill="#0c3a22" opacity=".28"/></svg>');
  m.querySelector('[data-ask="date"]').dataset.over = '';
  document.activeElement?.blur();
};
