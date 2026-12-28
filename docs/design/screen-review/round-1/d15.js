window.draw15 = () => {
  const f = document.querySelector('[data-hook="map-doing"]'), t = f.querySelector('p b').textContent, n = f.querySelector('p small').textContent, keys = [...f.querySelectorAll('.np-key')];
  const get = w => (n.match(new RegExp('(\\d+) ' + w)) || [0, 0])[1], C = LRFMapDraw.fill, T = LRFMapDraw.tones;
  const bed = tone => C(tone);
  const back = document.querySelector('.np-map-day')?.parentElement.querySelectorAll('.np-key[data-bare]');
  f.classList.add('d15'); f.innerHTML = '';
  const wk = document.createElement('div'); wk.className = 'wk';
  const a = back[0].cloneNode(true), z = back[1].cloneNode(true), b = document.createElement('b'); b.textContent = t; wk.append(a, b, z); f.append(wk);
  for (const [k, w, tone, line] of [['to start picking', 'start picking', T.crop({ grown: 1 })], ['in their last week', 'in their last week', T.crop({ pick: true })], ['to plant', 'to plant', T.open(), 1]]) {
    const d = document.createElement('span'); d.className = 'fg'; const i = document.createElement('i'); i.style.background = bed(tone); if (line) i.style.outline = '1.5px solid #8fc0a0', i.style.outlineOffset = '-1.5px'; i.textContent = get(k); d.append(i, w); f.append(d); }
  const ks = document.createElement('div'); ks.className = 'np-keys'; ks.append(keys[keys.length - 1]); f.append(ks);
};
