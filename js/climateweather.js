/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The full forecast, in a sheet over the houses (#505). It is the National Weather Service's, as the greenhouse service last read it
 * (/houses/weather). start(view) gives back { open }. view: observe(element, run) (js/climateview.js), which draws a chart again when its size changes.
 */
(function (root) {
  'use strict';
  const K = root.LRFClimateKit,
    C = root.LRFClimateCharts;
  const { WX, HOUR, WXK, dayStart, dayWord, el, hourText, num, wxFlags, wxGust, wxNear, wxSource, wxSunTimes, wxWind } = K;
  const { drawWxStrip } = C;
  function start(view) {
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
          if (WX.strip) WX.strip.setPlayhead(Date.now());
        };
      wireScrub(box, () => WX.strip);
      requestAnimationFrame(draw);
      view.observe(box, draw);
      sp.appendChild(
        el(
          'p',
          'cl-cap',
          'Shaded hours are night, sunset to sunrise. Wind bars are the steady wind; the marks above them are gusts. Blue bars are the chance of rain. Slide across to read an hour.'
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
    /** A finger slid across a chart, or a mouse over it, shows the values there; a finger's stay for a moment after it lifts. */
    function wireScrub(box, getApi) {
      let held = false, hideT = 0;
      const show = e => {
        const api = getApi(), r = box.getBoundingClientRect();
        if (api) api.hover(e.clientX - r.left, e.clientY - r.top);
      };
      const hide = () => {
        const api = getApi();
        if (api) api.unhover();
      };
      box.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        held = true;
        box.setPointerCapture(e.pointerId);
        clearTimeout(hideT);
        show(e);
      });
      box.addEventListener('pointermove', e => {
        if (held || e.pointerType === 'mouse') show(e);
      });
      const end = e => {
        if (!held) return;
        held = false;
        if (e.pointerType !== 'mouse') hideT = setTimeout(hide, 1400);
      };
      box.addEventListener('pointerup', end);
      box.addEventListener('pointercancel', end);
      box.addEventListener('pointerleave', e => {
        if (!held && e.pointerType === 'mouse') hide();
      });
    }

    return { open };
  }
  root.LRFClimateWeather = { start };
})(typeof window !== 'undefined' ? window : globalThis);
