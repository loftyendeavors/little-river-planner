/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The Climate page's weather: the bar of hours at the foot of the page, and the sheet with all of it (#505). The forecast is the
 * National Weather Service's, as the greenhouse service last read it (/houses/weather).
 * start(view) works in the page's own frame and gives back { bar, barAt, open, scrub }: scrub(box, api) lets a chart be dragged across.
 * view: $ (find in the page), FOCUS, T (the hour: js/climateview.js), setOff, sceneMs, observe.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit,
    C = root.LRFClimateCharts;
  const {
    WX,
    HOUR,
    P1,
    WXK,
    clockOf,
    clr,
    dayStart,
    dayWord,
    el,
    heatTonight,
    hourText,
    maxOf,
    minOf,
    num,
    setText,
    sv,
    wxFlags,
    wxGust,
    wxNear,
    wxPhase,
    wxRowAt,
    wxSkyWord,
    wxSource,
    wxSunTimes,
    wxWind
  } = K;
  const { drawWxStrip } = C;
  function start(view) {
    const { $ } = view;
    /** A sheet over everything: the browser's own dialog, so that Tab, Escape and what lies behind are its to keep. */
    function openSheet(title, lead) {
      const sh = el('dialog', 'dialog cl-sheet');
      sh.setAttribute('aria-label', title);
      sh.dataset.hook = 'climate-sheet';
      sh.appendChild(el('h2', null, title));
      if (lead) sh.appendChild(el('p', 'cl-cap', lead));
      const body = sh.appendChild(el('div', 'cl-sheet-b')),
        done = sh.appendChild(el('div', 'dialog-actions')).appendChild(el('button', 'btn main', 'Done'));
      done.type = 'button';
      done.addEventListener('click', () => sh.close());
      sh.addEventListener('click', e => {
        if (e.target === sh) sh.close();
      });
      sh.addEventListener('close', () => {
        WX.strip = null;
        sh.remove();
      });
      document.body.appendChild(sh);
      sh.showModal();
      return { body, close: () => sh.close() };
    }
    /** The fuller Weather sheet. */
    function open() {
      const W = K.W;
      if (!W) return;
      const s0 = wxSource(),
        sh = openSheet('Weather', s0 ? s0.text + (s0.old ? '. This forecast is old.' : '.') : ''),
        body = sh.body;
      const sec = t => {
        const q = body.appendChild(el('section'));
        q.appendChild(el('h3', null, t));
        return q;
      };
      const now = Date.now(),
        flags = wxFlags(W, WX.rows, now),
        al = flags.filter(f => f.k === 'alert');
      al.forEach(a => {
        const d = body.appendChild(el('div', 'cl-alert'));
        d.appendChild(el('b', 'row-name', a.text + '.'));
        if (a.sub) d.appendChild(el('span', null, a.sub));
        const g = wxGust((W.alerts || []).find(x => a.text.indexOf(x.event) === 0));
        d.appendChild(
          el('span', null, (g ? 'Gusts to ' + g + ' mph can lift poly and tear vents open. ' : '') + 'Check that vents close and doors latch before it comes.')
        );
      });
      /* now */
      const st = W.now || {},
        nw = sec('Now'),
        dl = nw.appendChild(el('dl')),
        add = (k, v) => {
          if (v == null || v === '') return;
          dl.appendChild(el('dt', null, k));
          dl.appendChild(el('dd', null, v));
        };
      const o = WX.out,
        nr = wxNear(now);
      add(
        'Temperature',
        o
          ? Math.round(o.v) +
              '°F' +
              (o.src === 'forecast'
                ? ', forecast for this hour'
                : o.src === 'reading'
                  ? ', read hourly at the airport' + (Date.now() - o.at > 20 * 60000 ? ' at ' + hourText(new Date(o.at)) : '')
                  : '')
          : null
      );
      /* v0.15.1: when the reading and the forecast hour differ by more than 4°F the forecast's dew point and humidity belong to other air */
      const off = o && o.src !== 'forecast' && nr && nr.tempF != null && Math.abs(nr.tempF - o.v) > 4;
      if (off)
        add(
          'Forecast for this hour',
          Math.round(nr.tempF) +
            '°F, ' +
            Math.round(Math.abs(nr.tempF - o.v)) +
            '°F ' +
            (nr.tempF > o.v ? 'warmer' : 'colder') +
            " than the reading. The forecast's humidity and dew point are left out."
        );
      else {
        add('Dew point', nr && nr.dewF != null ? Math.round(nr.dewF) + '°F, forecast for this hour' : st.dewF != null ? Math.round(st.dewF) + '°F' : null);
        add('Humidity', nr && nr.rh != null ? Math.round(nr.rh) + '%, forecast for this hour' : st.rh != null ? Math.round(st.rh) + '%' : null);
      }
      add('Wind', nr ? wxWind(nr.windMph, nr.windDir, nr.gustMph) + (off ? ', forecast' : '') : wxWind(st.windMph, st.windDir, null));
      {
        /* feels like: the NWS wind chill of the temperature shown, 50°F or under with wind of 3 mph or more */
        const T = o ? o.v : nr ? nr.tempF : null,
          V = nr ? nr.windMph : st.windMph;
        if (T != null && V != null && T <= 50 && V >= 3) {
          const wc = 35.74 + 0.6215 * T - 35.75 * Math.pow(V, 0.16) + 0.4275 * T * Math.pow(V, 0.16);
          if (wc < T - 1) add('Feels like', Math.round(wc) + '°F with the wind');
        }
      }
      add('Sky', nr && nr.skyPct != null ? Math.round(nr.skyPct) + '% cloud cover' : st.sky ? String(st.sky) : null);
      if (st.pressureInHg != null) add('Pressure', num(st.pressureInHg, 2) + ' inHg' + (st.station ? ', ' + st.station : ''));
      if (st.at)
        add(
          'Station reading',
          (st.station ? st.station + ': ' : '') +
            (st.tempF != null ? Math.round(st.tempF) + '°F, ' : '') +
            (st.sky ? String(st.sky).toLowerCase() + ', ' : '') +
            'at ' +
            hourText(new Date(Date.parse(st.at))) +
            (dayStart(Date.parse(st.at)) === dayStart(now) ? '' : ' ' + dayWord(Date.parse(st.at)))
        );
      /* sun */
      const sn = sec('Sun'),
        t = sn.appendChild(el('table', null)),
        hd = t.appendChild(el('thead')).appendChild(el('tr'));
      ['', 'Sunrise', 'Sunset', 'Day length'].forEach(c => {
        const th = hd.appendChild(el('th', null, c));
        th.scope = 'col';
      });
      const tb = t.appendChild(el('tbody'));
      [0, 1].forEach(i => {
        const s = wxSunTimes(now + i * 864e5),
          tr = tb.appendChild(el('tr'));
        tr.appendChild(el('td', null, i ? 'Tomorrow' : 'Today'));
        tr.appendChild(el('td', null, s.rise ? hourText(new Date(s.rise)) : '–'));
        tr.appendChild(el('td', null, s.set ? hourText(new Date(s.set)) : '–'));
        tr.appendChild(el('td', null, s.len ? Math.floor(s.len / HOUR) + ' h ' + Math.round((s.len % HOUR) / 60000) + ' min' : '–'));
      });
      /* the strip */
      const sp = sec('Next 48 hours');
      const box = sp.appendChild(el('div', 'cl-strip')),
        draw = () => {
          if (!box.isConnected) {
            WX.strip = null;
            return;
          }
          WX.strip = drawWxStrip(box);
          if (WX.strip) WX.strip.setPlayhead(view.sceneMs());
        };
      wireScrub(box, () => WX.strip);
      requestAnimationFrame(draw);
      view.observe(box, draw);
      sp.appendChild(
        el(
          'p',
          'cl-cap',
          'Shaded hours are night, sunset to sunrise. Wind bars are the steady wind; the marks above them are gusts. Blue bars are the chance of rain. Drag across to move the page to another hour.'
        )
      );
      /* flags */
      const fl = sec('What to watch');
      const rest = flags.filter(f => f.k !== 'alert');
      if (!rest.length) fl.appendChild(el('p', 'cl-cap', 'No frost, high wind or likely rain in the forecast hours.'));
      rest.forEach(f => {
        const l = fl.appendChild(el('p', f.warn ? 'cl-watch' : null));
        if (f.frost) l.appendChild(el('i', 'cl-dot frost'));
        l.appendChild(document.createTextNode(f.text + '.'));
      });
      /* the forecaster's words */
      if (Array.isArray(W.periods) && W.periods.length) {
        const pw = sec("In the forecaster's words");
        W.periods.slice(0, 6).forEach(p => {
          if (!p) return;
          const l = pw.appendChild(el('p'));
          l.appendChild(
            el('b', null, String(p.name || '') + (p.lowF != null ? ', low ' + p.lowF + '°F' : p.highF != null ? ', high ' + p.highF + '°F' : '') + '. ')
          );
          l.appendChild(document.createTextNode(String(p.text || '')));
        });
      }
      /* how the estimate is made */
      const how = sec('How the air inside is estimated');
      const days = ' By day the sun adds up to ' + WXK.gainF.poly + '°F, ' + WXK.gainF.glass + '°F under glass, at a clear winter noon, less with cloud.';
      how.appendChild(
        el(
          'p',
          'cl-cap',
          'At night a house sits at the temperature its heat comes on at or 3°F over outside, whichever is higher.' +
            days +
            ' It starts from the last reading and follows with a 2-hour lag.'
        )
      );
      how.appendChild(el('p', 'cl-cap', 'An estimate, not yet checked against the houses’ own readings.'));
      if (W.sourceUrl && /^https:\/\//.test(String(W.sourceUrl))) {
        const a = how.appendChild(el('a', 'cl-link', 'The forecast at the National Weather Service'));
        a.href = String(W.sourceUrl);
        a.target = '_blank';
        a.rel = 'noopener';
      }
    }
    /* a chart dragged across moves the page's hour; a mouse over it shows the values there */
    function wireScrub(box, getApi) {
      let r = null,
        hideT = 0;
      box.addEventListener('pointerdown', e => {
        const api = getApi();
        if (!api || e.button > 0) return;
        r = box.getBoundingClientRect();
        box.setPointerCapture(e.pointerId);
        view.T.drag = true;
        clearTimeout(hideT);
        view.setOff((api.msAt(e.clientX - r.left) - Date.now()) / HOUR, true);
        api.hover(e.clientX - r.left, e.clientY - r.top);
      });
      box.addEventListener('pointermove', e => {
        const api = getApi();
        if (!api) return;
        const rr = r || box.getBoundingClientRect();
        if (r) view.setOff((api.msAt(e.clientX - r.left) - Date.now()) / HOUR, true);
        if (r || e.pointerType === 'mouse') api.hover(e.clientX - rr.left, e.clientY - rr.top);
      });
      const end = e => {
        if (!r) return;
        r = null;
        view.T.drag = false;
        view.setOff(view.T.off, true);
        const api = getApi();
        if (api && e && e.pointerType !== 'mouse')
          hideT = setTimeout(() => {
            const a2 = getApi();
            if (a2) a2.unhover();
          }, 1400);
      };
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', end);
      box.addEventListener('pointerleave', e => {
        if (!r && e.pointerType === 'mouse') {
          const api = getApi();
          if (api) api.unhover();
        }
      });
    }

    /* ---------- the weather bar: now, then a tile every three hours. A press moves the whole page to that hour. ---------- */
    const WT = { key: '', tiles: [], touch: 0 };
    /* pressed or scrolled: for a moment the bar is not scrolled to the hour by itself */
    for (const event of ['pointerdown', 'wheel', 'touchstart'])
      $('#clHours').addEventListener(
        event,
        () => {
          WT.touch = Date.now();
        },
        { passive: true }
      );
    function bar() {
      const host = $('#clHours'),
        W = K.W,
        now = Date.now(),
        rows = WX.rows.filter(r => r.ms >= now - 30 * 60000 && r.tempF != null),
        on = !!W && rows.length > 1;
      $('#clSky').hidden = $('#clSky2').hidden = !on;
      host.hidden = !on;
      if (!on) {
        WT.key = '';
        WT.tiles = [];
        return;
      }
      const picks = rows.filter((r, i) => i === 0 || Math.round((r.ms - rows[0].ms) / HOUR) % 3 === 0),
        h = K.S.houses[view.FOCUS.id],
        warm = h ? heatTonight(h) : null;
      const key = JSON.stringify([picks.map(r => [r.ms, r.tempF, r.skyPct, r.windMph]), WX.out && WX.out.v, (W.alerts || []).length, warm && warm.ms]);
      if (key === WT.key) return;
      WT.key = key;
      clr(host);
      WT.tiles = [];
      let group = null,
        day = null;
      picks.forEach((r, i) => {
        const end = picks[i + 1] ? picks[i + 1].ms : r.ms + 3 * HOUR,
          block = rows.filter(q => q.ms >= r.ms && q.ms < end);
        const low = minOf(block.map(q => q.tempF)),
          gust = maxOf(block.map(q => q.gustMph || 0)),
          rain = maxOf(block.map(q => q.popPct || 0)),
          frost = low <= WXK.frostF;
        const alert = (W.alerts || []).some(a => Date.parse(a.from) < end && Date.parse(a.to) > r.ms),
          windy = alert || block.some(q => (q.gustMph || 0) >= WXK.gustMph || (q.windMph || 0) >= WXK.windMph);
        if (dayStart(r.ms) !== day) {
          day = dayStart(r.ms);
          group = wtDay(host, day, now);
        }
        const b = group.appendChild(el('button', 'cl-hr' + (wxPhase(r.ms).isDay ? '' : ' night')));
        b.type = 'button';
        b.appendChild(el('span', null, i === 0 ? 'Now' : hourText(new Date(r.ms))));
        wtIcon(b, r.ms, r, frost, rain);
        const shows = Math.round(i === 0 && WX.out ? WX.out.v : frost ? low : r.tempF);
        b.appendChild(el('b', null, shows + '°'));
        const plain = r.windMph == null ? '' : r.windMph < 1 ? 'Calm' : 'Wind ' + Math.round(r.windMph);
        const flag = frost ? 'Frost' : windy && gust >= 30 ? 'Gust ' + Math.round(gust) : rain >= 50 ? 'Rain ' + Math.round(rain) + '%' : '';
        b.appendChild(el('span', flag ? (frost ? 'frost' : 'warn') : null, flag || plain));
        const wind = r.windMph == null ? '' : ', wind ' + wxWind(r.windMph, r.windDir, r.gustMph);
        b.setAttribute(
          'aria-label',
          clockOf(r.ms) +
            ': ' +
            shows +
            '°F, ' +
            wxSkyWord(r.skyPct).toLowerCase() +
            wind +
            (rain >= 10 ? ', rain ' + Math.round(rain) + '%' : '') +
            (frost ? ', frost' : '') +
            (alert ? ', weather alert' : '')
        );
        b.addEventListener('click', () => view.setOff(i === 0 ? 0 : (r.ms - Date.now()) / HOUR, true));
        WT.tiles.push({ ms: r.ms, end, b });
      });
    }
    /* the hour's icon: sun or moon by the hour, cloud by cover, rain at 50% or more, frost at 32°F */
    function wtIcon(b, ms, r, frost, pop) {
      const s = sv('svg', { viewBox: '0 0 24 24', width: 22, height: 22, 'aria-hidden': 'true' }, b.appendChild(el('i'))),
        sky = r && r.skyPct != null ? r.skyPct : 30,
        day = wxPhase(ms).isDay;
      const sun = (x, y, rr) => {
        const g = sv('g', { stroke: '#e2a12e', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, s);
        for (let k = 0; k < 8; k++) {
          const a = (k * Math.PI) / 4;
          sv(
            'line',
            {
              x1: P1(x + Math.cos(a) * (rr + 2)),
              y1: P1(y + Math.sin(a) * (rr + 2)),
              x2: P1(x + Math.cos(a) * (rr + 4)),
              y2: P1(y + Math.sin(a) * (rr + 4))
            },
            g
          );
        }
        sv('circle', { cx: x, cy: y, r: rr, fill: '#f2b53c' }, s);
      };
      const moon = (x, y, k) =>
        sv(
          'path',
          {
            d:
              'M' +
              P1(x + 1.6 * k) +
              ',' +
              P1(y - 5.2 * k) +
              ' A' +
              P1(5.4 * k) +
              ',' +
              P1(5.4 * k) +
              ' 0 1,0 ' +
              P1(x + 5.2 * k) +
              ',' +
              P1(y + 1.6 * k) +
              ' A' +
              P1(4.2 * k) +
              ',' +
              P1(4.2 * k) +
              ' 0 0,1 ' +
              P1(x + 1.6 * k) +
              ',' +
              P1(y - 5.2 * k) +
              ' Z',
            fill: '#8a97a1'
          },
          s
        );
      const cloud = (dy, c) =>
        sv('path', { d: 'M7 ' + (18 + dy) + 'h10.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6-1.2A3.9 3.9 0 0 0 7 ' + (18 + dy) + 'z', fill: c }, s);
      if (frost) {
        const g = sv('g', { stroke: '#4a82a3', 'stroke-width': 1.7, 'stroke-linecap': 'round' }, s);
        [
          [12, 4, 12, 20],
          [5, 8, 19, 16],
          [19, 8, 5, 16]
        ].forEach(l => sv('line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3] }, g));
        return;
      }
      if (pop >= 50) {
        cloud(-3, '#8f9ba4');
        const g = sv('g', { stroke: '#4a82a3', 'stroke-width': 1.6, 'stroke-linecap': 'round' }, s);
        [
          [9, 17],
          [13, 18],
          [17, 17]
        ].forEach(p => sv('line', { x1: p[0], y1: p[1], x2: p[0] - 1.5, y2: p[1] + 4 }, g));
        return;
      }
      if (sky <= 35) {
        if (day) sun(12, 12, 4.5);
        else moon(10, 12, 1.25);
        return;
      }
      if (sky <= 75) {
        if (day) {
          sun(9, 9, 3.4);
          cloud(1, '#b4bec6');
        } else {
          moon(9, 9, 0.85);
          cloud(2, '#a3aeb6');
        }
        return;
      }
      cloud(0, '#9aa5ad');
    }
    /* a day's group: its name, high and low over the hours still ahead, and the one thing to watch */
    function wtDay(host, d0, now) {
      const g = host.appendChild(el('div', 'cl-hday')),
        hd = g.appendChild(el('div', 'cl-hday-h')),
        t0 = dayStart(now);
      const rs = (WX.long || WX.rows).filter(q => dayStart(q.ms) === d0 && q.ms >= now - 30 * 60000 && q.tempF != null),
        ts = rs.map(q => q.tempF);
      hd.appendChild(
        el('b', null, d0 === t0 ? 'Today' : d0 === dayStart(t0 + 36 * HOUR) ? 'Tomorrow' : new Date(d0).toLocaleDateString([], { weekday: 'long' }))
      );
      if (ts.length > 1)
        hd.appendChild(el('span', null, 'High ' + Math.round(Math.max.apply(null, ts)) + '° · Low ' + Math.round(Math.min.apply(null, ts)) + '°'));
      const al = ((K.W.alerts || [])).find(a => {
        const f = Date.parse(a.from),
          t = Date.parse(a.to);
        return f && t && f < d0 + 864e5 && t > Math.max(d0, now);
      });
      const note = al
        ? String(al.event || 'Alert').replace(/^High Wind Warning$/i, 'Wind warning')
        : ts.some(v => v <= 32)
          ? 'Frost'
          : rs.some(q => (q.popPct || 0) >= 50)
            ? 'Rain'
            : '';
      if (note) hd.appendChild(el('span', 'cl-watch', note));
      return g.appendChild(el('div', 'cl-hday-r'));
    }
    /** The bar at an hour: the tile it falls in, and the read-out's line of weather. */
    function barAt(ms) {
      if (!WT.tiles.length) return;
      const host = $('#clHours'),
        atN = Math.abs(ms - Date.now()) < 3 * 60000;
      let on = atN ? WT.tiles[0] : null;
      if (!on)
        WT.tiles.forEach(t => {
          if (ms >= t.ms - 30 * 60000 && ms < t.end - 30 * 60000) on = t;
        });
      WT.tiles.forEach(t => {
        const is = t === on;
        if (t.b.classList.contains('on') !== is) {
          t.b.classList.toggle('on', is);
          if (is) t.b.setAttribute('aria-current', 'true');
          else t.b.removeAttribute('aria-current');
        }
      });
      if (on && Date.now() - WT.touch > 2500 && host.scrollTo && host.scrollWidth > host.clientWidth + 4)
        host.scrollTo({
          left: Math.max(0, on.b.getBoundingClientRect().left - host.getBoundingClientRect().left + host.scrollLeft - host.clientWidth / 2 + 40),
          behavior: view.T.drag ? 'auto' : 'smooth'
        });
      /* the read-out's two lines of weather for the hour shown */
      const r = wxRowAt(ms),
        sn = wxSunTimes(ms),
        nxt = sn.rise && ms < sn.rise ? 'sunrise ' + hourText(new Date(sn.rise)) : sn.set && ms < sn.set ? 'sunset ' + hourText(new Date(sn.set)) : '';
      setText($('#clSky'), !r ? '' : [wxSkyWord(r.skyPct), r.windMph != null ? 'wind ' + wxWind(r.windMph, r.windDir, r.gustMph) : ''].filter(Boolean).join(', '));
      setText($('#clSky2'), !r ? '' : [(r.popPct || 0) >= 10 ? 'rain ' + Math.round(r.popPct) + '%' : '', nxt].filter(Boolean).join(' · ').replace(/^./, c => c.toUpperCase()));
    }

    return { bar, barAt, open, scrub: wireScrub };
  }
  root.LRFClimateWeather = { start };
})(typeof window !== 'undefined' ? window : globalThis);
