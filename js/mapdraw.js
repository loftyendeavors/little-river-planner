/* Little River Farm Planner — canvas renderer for the farm map.
 *
 * Drawing only, no planning or layout rules: js/map.js supplies the scene (photo, plates, beds,
 * fills, rows, labels, tags, garden pills) and the view transform, and this file paints them onto
 * a 2D canvas with the same look as the SVG map.
 *
 * Interactive overlays (selection grips, drop ghosts, Edit layout handles, call-out buttons) and
 * printing stay in the page / SVG as before.
 */
(function (root) {
  'use strict';

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const DEG = Math.PI / 180;

  // ── colour & font token reading from css/app.css (zero drift from the stylesheet) ──
  let theme = null;
  let resolveCtx = null;
  const colorCache = new Map();

  function resolveColor(value, fallback) {
    const raw = String(value || '').trim();
    if (!raw) {
      return fallback || 'transparent';
    }
    if (colorCache.has(raw)) {
      return colorCache.get(raw);
    }
    let out = raw;
    if (raw.includes('var(') || raw.includes('color-mix(')) {
      const probe = document.createElement('span');
      probe.style.color = raw;
      probe.style.display = 'none';
      document.body.append(probe);
      const computed = root.getComputedStyle(probe).color;
      probe.remove();
      if (computed) {
        out = computed;
      }
    } else if (typeof document !== 'undefined') {
      if (!resolveCtx) {
        const cv = document.createElement('canvas');
        cv.width = 1;
        cv.height = 1;
        resolveCtx = cv.getContext('2d');
      }
      if (resolveCtx) {
        resolveCtx.fillStyle = '#000000';
        resolveCtx.fillStyle = raw;
        out = resolveCtx.fillStyle;
      }
    }
    colorCache.set(raw, out);
    return out;
  }

  function measureCentralRatio(family, weight) {
    if (typeof document === 'undefined') {
      return 0.36;
    }
    if (!resolveCtx) {
      const cv = document.createElement('canvas');
      cv.width = 1;
      cv.height = 1;
      resolveCtx = cv.getContext('2d');
    }
    if (!resolveCtx) {
      return 0.36;
    }
    resolveCtx.font = `${weight} 100px ${family}`;
    resolveCtx.textBaseline = 'alphabetic';
    const m = resolveCtx.measureText('Mg');
    if (typeof m.fontBoundingBoxAscent === 'number' && typeof m.fontBoundingBoxDescent === 'number') {
      return (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 200;
    }
    return 0.36;
  }

  function readTheme() {
    const cs = root.getComputedStyle(document.documentElement);
    const tok = (name, fb) => resolveColor(cs.getPropertyValue(name).trim(), fb);
    const rawFont = (name, fb) => {
      const v = cs.getPropertyValue(name).trim();
      return v || fb;
    };
    const flagHex = cs.getPropertyValue('--flag').trim() || '#e4521b';
    const inkHex = cs.getPropertyValue('--ink').trim() || '#13241c';
    const lensVars = {};
    const names = [
      '--lens-empty', '--rev-idle',
      '--rev-0', '--rev-1', '--rev-2', '--rev-3', '--rev-4', '--rev-5',
      '--use-0', '--use-1', '--use-2', '--use-3', '--use-4', '--use-5',
    ];
    for (const name of names) {
      lensVars[`var(${name})`] = tok(name, '#fbfcfb');
    }
    const body = rawFont('--body', '"Instrument Sans", sans-serif');
    const display = rawFont('--display', '"Instrument Sans", sans-serif');
    const mono = rawFont('--mono', '"Instrument Sans", sans-serif');
    theme = {
      paper: tok('--paper', '#eff1ee'),
      surface: tok('--surface', '#ffffff'),
      ink: tok('--ink', '#13241c'),
      ink2: tok('--ink-2', '#36453d'),
      muted: tok('--muted', '#647069'),
      line: tok('--line', 'rgba(19, 36, 28, 0.13)'),
      bedEmpty: tok('--bed-empty', 'rgba(255, 255, 255, 0.72)'),
      bedLine: tok('--bed-line', 'rgba(19, 36, 28, 0.55)'),
      flag: tok('--flag', '#e4521b'),
      flagDeep: tok('--flag-deep', '#b83a0b'),
      bad: tok('--bad', '#b43a2a'),
      willPlantFill: resolveColor(`color-mix(in srgb, ${flagHex} 16%, transparent)`, 'rgba(228, 82, 27, 0.16)'),
      dropPartialStroke: resolveColor(`color-mix(in srgb, ${inkHex} 70%, transparent)`, 'rgba(19, 36, 28, 0.70)'),
      body,
      display,
      mono,
      bodyCentral: measureCentralRatio(body, 600),
      displayCentral: measureCentralRatio(display, 650),
      monoCentral: measureCentralRatio(mono, 600),
      lensVars,
    };
    hatchPatterns.clear();
    return theme;
  }

  function getTheme() {
    return theme || readTheme();
  }

  function fontSpec(weight, px, family) {
    return `${weight} ${px}px ${family}`;
  }

  // ── cached offscreen photo & filtered bitmaps (zero per-frame ctx.filter) ──
  const photoCache = {
    url: '',
    img: null,
    ready: false,
    filtered: new Map(),
    onLoad: null,
  };

  function setPhoto(url, onLoad) {
    photoCache.onLoad = onLoad || null;
    const next = String(url || '');
    if (next === photoCache.url) {
      return photoCache.ready;
    }
    photoCache.url = next;
    photoCache.img = null;
    photoCache.ready = false;
    photoCache.filtered.clear();
    if (!next) {
      return false;
    }
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (photoCache.url !== next) {
        return;
      }
      photoCache.ready = true;
      photoCache.filtered.clear();
      if (photoCache.onLoad) {
        photoCache.onLoad();
      }
    };
    img.src = next;
    photoCache.img = img;
    if (img.complete && img.naturalWidth > 0) {
      photoCache.ready = true;
    }
    return photoCache.ready;
  }

  function photoSource(filterKey) {
    if (!photoCache.ready || !photoCache.img) {
      return null;
    }
    if (filterKey === 'none') {
      return photoCache.img;
    }
    if (photoCache.filtered.has(filterKey)) {
      return photoCache.filtered.get(filterKey);
    }
    const src = photoCache.img;
    const w = src.naturalWidth || 1;
    const h = src.naturalHeight || 1;
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const octx = off.getContext('2d');
    if (!octx) {
      return src;
    }
    octx.filter = filterKey === 'layout' ? 'saturate(0.5) brightness(0.72)' : 'saturate(0.7) brightness(0.9)';
    octx.drawImage(src, 0, 0, w, h);
    octx.filter = 'none';
    photoCache.filtered.set(filterKey, off);
    return off;
  }

  // ── cached 9-slice shadow for the photo sheet (.map-sheet) ──
  // Matches css/app.css line 4006:
  //   border-radius: 12px
  //   box-shadow: 0 0 0 1px rgb(19 36 28 / 0.22),
  //               0 2px 4px rgb(19 36 28 / 0.22),
  //               0 14px 28px -6px rgb(19 36 28 / 0.26),
  //               0 40px 80px -24px rgb(19 36 28 / 0.4)
  const SHEET_PAD = 128;
  const SHEET_CORE = 260;
  const SHEET_RADIUS = 12;
  let sheetShadowSprite = null;

  function getSheetShadowSprite() {
    if (sheetShadowSprite) {
      return sheetShadowSprite;
    }
    const size = SHEET_CORE + 2 * SHEET_PAD;
    const cv = document.createElement('canvas');
    cv.width = size;
    cv.height = size;
    const c = cv.getContext('2d');
    if (!c) {
      return null;
    }
    const x0 = SHEET_PAD;
    const y0 = SHEET_PAD;
    const layers = [
      { dy: 40, blur: 80, spread: -24, color: 'rgba(19, 36, 28, 0.40)' },
      { dy: 14, blur: 28, spread: -6, color: 'rgba(19, 36, 28, 0.26)' },
      { dy: 2, blur: 4, spread: 0, color: 'rgba(19, 36, 28, 0.22)' },
    ];
    for (const s of layers) {
      const rx = x0 - s.spread;
      const ry = y0 - s.spread;
      const rw = SHEET_CORE + 2 * s.spread;
      const rh = SHEET_CORE + 2 * s.spread;
      const rr = Math.max(0, SHEET_RADIUS + s.spread);
      c.save();
      c.fillStyle = '#000000';
      c.shadowColor = s.color;
      c.shadowBlur = s.blur;
      c.shadowOffsetX = 0;
      c.shadowOffsetY = s.dy;
      c.beginPath();
      c.roundRect(rx, ry, rw, rh, rr);
      c.fill();
      c.restore();
    }
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000000';
    c.beginPath();
    c.roundRect(x0, y0, SHEET_CORE, SHEET_CORE, SHEET_RADIUS);
    c.fill();
    c.restore();
    sheetShadowSprite = cv;
    return cv;
  }

  function drawSheetShadow(ctx, px, py, pw, ph, cssW, cssH) {
    if (px <= -2 && py <= -2 && px + pw >= cssW + 2 && py + ph >= cssH + 2) {
      return;
    }
    const sprite = getSheetShadowSprite();
    if (sprite && pw >= SHEET_RADIUS * 2 && ph >= SHEET_RADIUS * 2) {
      const cap = SHEET_PAD + SHEET_RADIUS;
      const mid = SHEET_CORE - 2 * SHEET_RADIUS;
      const total = sprite.width;
      const dx0 = px - SHEET_PAD;
      const dy0 = py - SHEET_PAD;
      const dwMid = Math.max(0, pw - 2 * SHEET_RADIUS);
      const dhMid = Math.max(0, ph - 2 * SHEET_RADIUS);
      const dx1 = px + pw - SHEET_RADIUS;
      const dy1 = py + ph - SHEET_RADIUS;
      const s1 = total - cap;
      // 4 corners
      ctx.drawImage(sprite, 0, 0, cap, cap, dx0, dy0, cap, cap);
      ctx.drawImage(sprite, s1, 0, cap, cap, dx1, dy0, cap, cap);
      ctx.drawImage(sprite, 0, s1, cap, cap, dx0, dy1, cap, cap);
      ctx.drawImage(sprite, s1, s1, cap, cap, dx1, dy1, cap, cap);
      // 4 edges (interior left empty)
      if (dwMid > 0) {
        ctx.drawImage(sprite, cap, 0, mid, cap, px + SHEET_RADIUS, dy0, dwMid, cap);
        ctx.drawImage(sprite, cap, s1, mid, cap, px + SHEET_RADIUS, dy1, dwMid, cap);
      }
      if (dhMid > 0) {
        ctx.drawImage(sprite, 0, cap, cap, mid, dx0, py + SHEET_RADIUS, cap, dhMid);
        ctx.drawImage(sprite, s1, cap, cap, mid, dx1, py + SHEET_RADIUS, cap, dhMid);
      }
    }
    // Crisp 1px outer ring: 0 0 0 1px rgb(19 36 28 / 0.22)
    ctx.save();
    ctx.strokeStyle = 'rgba(19, 36, 28, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(px - 0.5, py - 0.5, pw + 1, ph + 1, SHEET_RADIUS + 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // ── cached diagonal hatch pattern for resting beds (.is-resting) ──
  const hatchPatterns = new Map();

  function getHatchPattern(ctx, onPhoto) {
    const key = onPhoto ? 'photo' : 'plain';
    if (hatchPatterns.has(key)) {
      return hatchPatterns.get(key);
    }
    const T = getTheme();
    const scale = 4;
    const size = 6 * scale;
    const tile = document.createElement('canvas');
    tile.width = size;
    tile.height = size;
    const c = tile.getContext('2d');
    if (!c) {
      return onPhoto ? '#fbfcfb' : T.bedEmpty;
    }
    c.fillStyle = onPhoto ? '#fbfcfb' : T.bedEmpty;
    c.fillRect(0, 0, size, size);
    c.strokeStyle = onPhoto ? 'rgba(19, 36, 28, 0.24)' : T.bedLine;
    c.lineWidth = 1.5 * scale;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(0, size);
    c.stroke();
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat && typeof DOMMatrix !== 'undefined' && pat.setTransform) {
      pat.setTransform(new DOMMatrix().rotate(45).scale(1 / scale));
    }
    hatchPatterns.set(key, pat);
    return pat;
  }

  // ── reusable downscaled offscreen canvas for plate drop shadows ──
  let plateShadowCv = null;
  let plateShadowCtx = null;

  function ensurePlateShadowCanvas(w, h) {
    if (!plateShadowCv) {
      plateShadowCv = document.createElement('canvas');
      plateShadowCtx = plateShadowCv.getContext('2d');
    }
    if (plateShadowCv.width !== w || plateShadowCv.height !== h) {
      plateShadowCv.width = w;
      plateShadowCv.height = h;
    }
    return plateShadowCtx;
  }

  function tracePlatePath(ctx, plate) {
    if (plate.kind === 'poly') {
      const pts = plate.pts;
      if (!pts || pts.length < 3) {
        return;
      }
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      }
      ctx.closePath();
      return;
    }
    ctx.beginPath();
    const r = Math.max(0, Math.min(plate.rxCorner || 0, plate.w / 2, plate.h / 2));
    if (r > 0) {
      ctx.roundRect(plate.x, plate.y, plate.w, plate.h, r);
    } else {
      ctx.rect(plate.x, plate.y, plate.w, plate.h);
    }
  }

  function drawPlateTransform(ctx, plate) {
    if (plate.kind === 'poly') {
      return;
    }
    if (plate.tx || plate.ty) {
      ctx.translate(plate.tx, plate.ty);
    }
    if (plate.rot) {
      ctx.rotate(plate.rot * DEG);
    }
  }

  function drawPlates(ctx, plates, view, ox, oy, cssW, cssH, onPhoto, layout, moving) {
    const z = view.z;
    const vx = ox + view.x;
    const vy = oy + view.y;
    const pad = 28;
    const visible = [];
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      const sx0 = p.x0 * z + vx;
      const sx1 = p.x1 * z + vx;
      const sy0 = p.y0 * z + vy;
      const sy1 = p.y1 * z + vy;
      if (sx1 < -pad || sx0 > cssW + pad || sy1 < -pad || sy0 > cssH + pad) {
        continue;
      }
      visible.push(p);
    }
    if (!visible.length) {
      return;
    }

    // Soft plate drop shadow rendered once on an offscreen buffer (0.25x while moving, 1x when settled).
    // CSS drop-shadow(0 1px 1px ...) + drop-shadow(0 5px 9px ...) on photo,
    // or drop-shadow(0 1px 1px ...) + drop-shadow(0 5px 10px ...) without photo.
    const scale = moving ? 0.25 : 1;
    const sw = Math.max(1, Math.ceil(cssW * scale));
    const sh = Math.max(1, Math.ceil(cssH * scale));
    const sctx = ensurePlateShadowCanvas(sw, sh);
    if (sctx) {
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.clearRect(0, 0, sw, sh);

      const softBlur = (onPhoto ? 9 : 10) * 2 * scale;
      const softDy = 5 * scale;
      const softColor = onPhoto ? 'rgba(0, 0, 0, 0.16)' : 'rgba(0, 0, 0, 0.10)';
      const nearBlur = 2 * scale;
      const nearDy = 1 * scale;
      const nearColor = onPhoto ? 'rgba(0, 0, 0, 0.22)' : 'rgba(0, 0, 0, 0.12)';

      // Layer 1: wide soft fall
      sctx.save();
      sctx.setTransform(z * scale, 0, 0, z * scale, vx * scale, vy * scale);
      sctx.fillStyle = '#000000';
      sctx.shadowColor = softColor;
      sctx.shadowBlur = softBlur;
      sctx.shadowOffsetX = 0;
      sctx.shadowOffsetY = softDy;
      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        sctx.save();
        drawPlateTransform(sctx, p);
        tracePlatePath(sctx, p);
        sctx.fill();
        sctx.restore();
      }
      sctx.restore();

      // Layer 2: tight contact shadow
      sctx.save();
      sctx.setTransform(z * scale, 0, 0, z * scale, vx * scale, vy * scale);
      sctx.fillStyle = '#000000';
      sctx.shadowColor = nearColor;
      sctx.shadowBlur = nearBlur;
      sctx.shadowOffsetX = 0;
      sctx.shadowOffsetY = nearDy;
      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        sctx.save();
        drawPlateTransform(sctx, p);
        tracePlatePath(sctx, p);
        sctx.fill();
        sctx.restore();
      }
      sctx.restore();

      // Punch out interior so shadow never tints the 95%-opaque plate fill
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.setTransform(z * scale, 0, 0, z * scale, vx * scale, vy * scale);
      sctx.fillStyle = '#000000';
      for (let i = 0; i < visible.length; i++) {
        const p = visible[i];
        sctx.save();
        drawPlateTransform(sctx, p);
        tracePlatePath(sctx, p);
        sctx.fill();
        sctx.restore();
      }
      sctx.restore();

      ctx.drawImage(plateShadowCv, 0, 0, sw, sh, 0, 0, cssW, cssH);
    }

    // Crisp full-resolution plates (fill + 1px non-scaling hairline stroke)
    ctx.save();
    ctx.translate(vx, vy);
    ctx.scale(z, z);
    ctx.fillStyle = onPhoto ? 'rgba(246, 247, 245, 0.95)' : 'rgba(250, 251, 249, 0.96)';
    ctx.strokeStyle = onPhoto ? 'rgba(19, 36, 28, 0.16)' : 'rgba(19, 36, 28, 0.14)';
    ctx.lineWidth = 1 / z;
    if (layout) {
      ctx.setLineDash([3 / z, 3 / z]);
    }
    for (let i = 0; i < visible.length; i++) {
      const p = visible[i];
      ctx.save();
      drawPlateTransform(ctx, p);
      tracePlatePath(ctx, p);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // ── beds: base, fills, containers, wedges, row lines, edges ──
  function traceBedShape(ctx, geo) {
    ctx.beginPath();
    if (geo.shape === 'circle') {
      ctx.arc(0, 0, geo.W / 2, 0, Math.PI * 2);
      return;
    }
    const r = Math.min(geo.W, geo.L) * (geo.shape === 'cells' ? 0.04 : 0.1);
    ctx.roundRect(-geo.W / 2, -geo.L / 2, geo.W, geo.L, r);
  }

  function bedEdgeStyle(item, flags, T) {
    const { onPhoto, layout, lensOn, armed, dropping, hoveredBedId, mapFocused, keyBed } = flags;
    const lensed = lensOn && !layout && !!item.lensFill;
    const isHover = hoveredBedId === item.id;
    let stroke = onPhoto ? 'rgba(19, 36, 28, 0.38)' : T.bedLine;
    let width = 1;
    let dash = null;
    let cap = 'butt';

    if (lensed) {
      stroke = 'rgba(19, 36, 28, 0.55)';
      if (item.lensPersonal) {
        dash = [4, 3];
      }
    }
    if (isHover) {
      if (lensed) {
        stroke = '#13241c';
        width = 2.5;
        dash = null;
      } else {
        stroke = onPhoto ? '#13241c' : T.ink;
        width = onPhoto ? 2.5 : 2;
      }
    }
    if (item.hasSel) {
      stroke = T.flag;
      width = 1.5;
    }
    if (item.sel) {
      stroke = T.flag;
      width = 3;
      dash = null;
    }
    if (item.willPlant) {
      stroke = T.flag;
      width = 2.5;
      dash = [5, 4];
    }
    if (item.named) {
      stroke = T.flag;
      width = 3;
      dash = null;
    }
    if (item.mixing) {
      stroke = T.flag;
      width = 2;
      dash = null;
    }
    if (item.toSettle && !item.sel) {
      stroke = T.flag;
      width = 2.5;
      dash = null;
    }
    if (dropping || armed) {
      if (item.dropOk) {
        stroke = T.ink;
        width = 2.5;
        dash = null;
      } else if (item.dropPartial) {
        stroke = T.dropPartialStroke;
        width = 2;
        dash = [5, 4];
      }
      if (item.dropTarget) {
        stroke = item.dropBlocked ? T.bad : T.flag;
        width = 4;
        dash = null;
        if (item.dropPartial) {
          dash = [5, 4];
        } else if (item.dropSwap) {
          dash = [1.5, 4.5];
          cap = 'round';
        } else if (item.dropSplit) {
          dash = [2, 3];
        }
      }
    }
    if (mapFocused && keyBed === item.id) {
      stroke = T.flag;
      width = 2;
      dash = [4, 3];
    }
    if (layout) {
      width = 1.5;
    }
    return { stroke, width, dash, cap };
  }

  function drawBeds(ctx, items, view, ox, oy, cssW, cssH, flags) {
    const T = getTheme();
    const z = view.z;
    const vx = ox + view.x;
    const vy = oy + view.y;
    const { onPhoto, layout, lensOn, armed, dropping, wholeSeason, zRows } = flags;
    const lensShow = lensOn && !armed && !layout && !dropping;
    const fillStrokeW = 0.85 / z;
    const rowStrokeW = 1 / z;
    const visible = [];

    ctx.save();
    ctx.translate(vx, vy);
    ctx.scale(z, z);

    for (let idx = 0; idx < items.length; idx++) {
      const item = items[idx];
      const geo = item.liveGeo || item.geo;
      // Fast circle-radius bounding-box cull in screen pixels
      const sx = geo.x * z + vx;
      const sy = geo.y * z + vy;
      const radPx = item.halfDiag * z + 8;
      if (sx + radPx < 0 || sx - radPx > cssW || sy + radPx < 0 || sy - radPx > cssH) {
        continue;
      }
      visible.push(item);

      ctx.save();
      if (item.dim) {
        ctx.globalAlpha = 0.2;
      }
      ctx.translate(geo.x, geo.y);
      if (geo.rot) {
        ctx.rotate(geo.rot * DEG);
      }

      // 1. Base shape
      const useLens = lensShow && !!item.lensFill;
      let baseFill;
      if (useLens) {
        baseFill = T.lensVars[item.lensFill] || resolveColor(item.lensFill, '#fbfcfb');
      } else if (item.dropOk) {
        baseFill = '#ffffff';
      } else if (item.willPlant) {
        baseFill = T.willPlantFill;
      } else if (wholeSeason && item.planted) {
        baseFill = T.surface;
      } else if (item.resting && !item.planted) {
        baseFill = getHatchPattern(ctx, onPhoto);
      } else {
        baseFill = onPhoto ? '#fbfcfb' : T.bedEmpty;
      }
      traceBedShape(ctx, geo);
      ctx.fillStyle = baseFill;
      ctx.fill();

      // 2. Crop fills & row lines (hidden while a lens colours the ground)
      if (!useLens && item.shapes && item.shapes.length) {
        const prevAlpha = ctx.globalAlpha;
        let fillAlpha = 1;
        if (layout) {
          fillAlpha = 0.34;
        } else if (dropping && !item.dropOk && !item.dropTarget && !item.dropPartial) {
          fillAlpha = 0.6;
        }
        ctx.globalAlpha = prevAlpha * fillAlpha;
        ctx.strokeStyle = 'rgba(19, 36, 28, 0.24)';
        ctx.lineWidth = fillStrokeW;

        for (let j = 0; j < item.shapes.length; j++) {
          const sh = item.shapes[j];
          ctx.fillStyle = sh.fill;
          if (sh.kind === 'rect') {
            ctx.fillRect(sh.x, sh.y, sh.w, sh.h);
            ctx.strokeRect(sh.x, sh.y, sh.w, sh.h);
          } else if (sh.kind === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, sh.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (sh.kind === 'wedge') {
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.arc(0, 0, sh.r, sh.a0 - Math.PI / 2, sh.a1 - Math.PI / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (sh.kind === 'cells') {
            const cells = sh.cells;
            const cr = sh.r;
            if (sh.round) {
              for (let k = 0; k < cells.length; k++) {
                const pt = cells[k];
                ctx.beginPath();
                ctx.arc(pt[0], pt[1], cr, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
            } else {
              const cw = sh.cw;
              const ch = sh.ch;
              for (let k = 0; k < cells.length; k++) {
                const pt = cells[k];
                ctx.beginPath();
                ctx.roundRect(pt[0], pt[1], cw, ch, cr);
                ctx.fill();
                ctx.stroke();
              }
            }
          }
        }

        // Row lines (at z-rows zoom, On this date only)
        if (zRows && item.rows && item.rows.length) {
          let rowAlpha = 0.32;
          if (layout) {
            rowAlpha = 0.34;
          } else if (dropping && !item.dropOk && !item.dropTarget) {
            rowAlpha = item.dropPartial ? 1 : 0.6;
          }
          ctx.globalAlpha = prevAlpha * rowAlpha;
          ctx.lineWidth = rowStrokeW;
          for (let j = 0; j < item.rows.length; j++) {
            const rw = item.rows[j];
            ctx.strokeStyle = rw.stroke;
            ctx.beginPath();
            for (let k = 0; k < rw.xs.length; k++) {
              ctx.moveTo(rw.xs[k], rw.y0);
              ctx.lineTo(rw.xs[k], rw.y1);
            }
            ctx.stroke();
          }
        }
        ctx.globalAlpha = prevAlpha;
      }

      // 3. Bed edge stroke
      const edge = bedEdgeStyle(item, flags, T);
      traceBedShape(ctx, geo);
      ctx.strokeStyle = edge.stroke;
      ctx.lineWidth = edge.width / z;
      ctx.lineCap = edge.cap;
      if (edge.dash) {
        ctx.setLineDash(edge.dash.map(d => d / z));
      } else {
        ctx.setLineDash([]);
      }
      ctx.stroke();

      ctx.restore();
    }

    ctx.restore();
    return visible;
  }

  // ── in-bed labels and lens figures (drawn upright in screen pixels for sharp hinting) ──
  function drawBedLabels(ctx, visible, view, ox, oy, flags) {
    const T = getTheme();
    const z = view.z;
    const vx = ox + view.x;
    const vy = oy + view.y;
    const { labels, layout, lensOn, armed, dropping } = flags;
    if (!labels || layout) {
      return;
    }
    const lensShow = lensOn && !armed && !dropping;

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;

    for (let i = 0; i < visible.length; i++) {
      const item = visible[i];
      const geo = item.liveGeo || item.geo;
      const baseAlpha = item.dim ? 0.2 : 1;

      if (lensShow) {
        const lf = item.lensDraw;
        if (!lf || !lf.show || !lf.text) {
          continue;
        }
        const sx = geo.x * z + vx;
        const sy = geo.y * z + vy;
        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.translate(sx, sy);
        if (geo.rot + lf.rot) {
          ctx.rotate((geo.rot + lf.rot) * DEG);
        }
        ctx.font = fontSpec(600, 10.5, T.mono);
        ctx.textAlign = 'center';
        ctx.lineWidth = 10.5 * 0.3;
        ctx.strokeStyle = lf.light ? 'rgba(19, 36, 28, 0.72)' : 'rgba(255, 255, 255, 0.86)';
        ctx.fillStyle = lf.light ? '#ffffff' : '#10201a';
        const ly = 10.5 * T.monoCentral;
        ctx.strokeText(lf.text, 0, ly);
        ctx.fillText(lf.text, 0, ly);
        ctx.restore();
        continue;
      }

      if (!item.parts || !item.parts.length) {
        continue;
      }
      const rad = geo.rot * DEG;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);

      for (let j = 0; j < item.parts.length; j++) {
        const part = item.parts[j];
        const draw = part.draw;
        if (!draw || !draw.show) {
          continue;
        }
        const wx = geo.x + part.cx * cos - part.cy * sin;
        const wy = geo.y + part.cx * sin + part.cy * cos;
        const sx = wx * z + vx;
        const sy = wy * z + vy;
        const px = draw.px;
        const yOff = px * T.bodyCentral;
        const strokeStyle = part.dark ? 'rgba(10, 22, 16, 0.36)' : 'rgba(255, 255, 255, 0.42)';
        const fillStyle = part.dark ? '#ffffff' : '#13241c';

        ctx.save();
        ctx.globalAlpha = baseAlpha;
        ctx.translate(sx, sy);
        const angle = geo.rot + (draw.rot || 0);
        if (angle) {
          ctx.rotate(angle * DEG);
        }
        ctx.lineWidth = px * 0.12;
        ctx.strokeStyle = strokeStyle;
        ctx.fillStyle = fillStyle;

        if (draw.mode === '2') {
          ctx.textAlign = 'center';
          ctx.font = fontSpec(600, px, T.body);
          const y1 = -0.46 * px + yOff;
          ctx.strokeText(draw.line1, 0, y1);
          ctx.fillText(draw.line1, 0, y1);
          ctx.globalAlpha = baseAlpha * 0.82;
          ctx.font = fontSpec(400, px, T.body);
          const y2 = (-0.46 + 1.14) * px + yOff;
          ctx.strokeText(draw.line2, 0, y2);
          ctx.fillText(draw.line2, 0, y2);
        } else if (draw.mode === 'cv') {
          ctx.textAlign = 'left';
          const suffix = ' · ' + draw.line2;
          ctx.font = fontSpec(600, px, T.body);
          const w1 = ctx.measureText(draw.line1).width;
          ctx.font = fontSpec(400, px, T.body);
          const w2 = ctx.measureText(suffix).width;
          const x0 = -(w1 + w2) / 2;
          ctx.font = fontSpec(600, px, T.body);
          ctx.strokeText(draw.line1, x0, yOff);
          ctx.fillText(draw.line1, x0, yOff);
          ctx.globalAlpha = baseAlpha * 0.82;
          ctx.font = fontSpec(400, px, T.body);
          ctx.strokeText(suffix, x0 + w1, yOff);
          ctx.fillText(suffix, x0 + w1, yOff);
        } else {
          ctx.textAlign = 'center';
          ctx.font = fontSpec(600, px, T.body);
          ctx.strokeText(draw.line1, 0, yOff);
          ctx.fillText(draw.line1, 0, yOff);
        }
        ctx.restore();
      }
    }

    ctx.restore();
  }

  // ── bed tags (.bed-tag): bed numbers sitting beside each row ──
  function drawBedTags(ctx, visible, view, ox, oy, flags) {
    const T = getTheme();
    const z = view.z;
    const vx = ox + view.x;
    const vy = oy + view.y;
    const { labels, onPhoto, hoveredBedId } = flags;
    if (!labels) {
      return;
    }

    ctx.save();
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    const tagYOff = 9 * T.bodyCentral;

    for (let i = 0; i < visible.length; i++) {
      const item = visible[i];
      const tag = item.tagDraw;
      if (!tag || !tag.show || !tag.text) {
        continue;
      }
      const geo = item.liveGeo || item.geo;
      const rad = geo.rot * DEG;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const wx = geo.x + tag.lx * cos - tag.ly * sin;
      const wy = geo.y + tag.lx * sin + tag.ly * cos;
      const sx = wx * z + vx;
      const sy = wy * z + vy + tagYOff;
      const active = item.sel || item.hasSel || hoveredBedId === item.id;

      ctx.globalAlpha = item.dim ? 0.2 : 1;
      ctx.font = fontSpec(active ? 600 : 500, 9, T.body);
      ctx.textAlign = tag.anchor === 'end' ? 'right' : tag.anchor === 'start' ? 'left' : 'center';
      if (onPhoto) {
        ctx.lineWidth = 9 * 0.24;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
        ctx.strokeText(tag.text, sx, sy);
      }
      ctx.fillStyle = active ? T.ink : onPhoto ? T.ink2 : T.muted;
      ctx.fillText(tag.text, sx, sy);
    }

    ctx.restore();
  }

  // ── garden pills & names (#mapGardens) ──
  function drawGardenLabels(ctx, gardens, view, ox, oy, cssW, cssH, flags) {
    const T = getTheme();
    const z = view.z;
    const vx = ox + view.x;
    const vy = oy + view.y;
    const { labels, onPhoto, hoveredGardenId } = flags;
    if (!labels || !gardens || !gardens.length) {
      return;
    }

    ctx.save();
    ctx.font = fontSpec(650, 11, T.display);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 1;
    const gYOff = 11 * T.displayCentral;

    for (let i = 0; i < gardens.length; i++) {
      const g = gardens[i];
      if (!g.show) {
        continue;
      }
      const sx = g.gx * z + vx;
      const sy = g.ty * z + vy;
      const pw = g.sw;
      const ph = g.sh;
      const left = sx - pw / 2;
      const top = sy - ph / 2;
      if (left + pw < -12 || left > cssW + 12 || top + ph < -12 || top > cssH + 12) {
        continue;
      }
      const hovered = hoveredGardenId === g.id;
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = hovered ? T.flagDeep : onPhoto ? 'rgba(19, 36, 28, 0.82)' : 'rgba(246, 249, 246, 0.92)';
      ctx.beginPath();
      ctx.roundRect(left, top, pw, ph, 4);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = hovered ? T.flagDeep : onPhoto ? 'rgba(255, 255, 255, 0.22)' : T.line;
      ctx.beginPath();
      ctx.roundRect(left, top, pw, ph, 4);
      ctx.stroke();

      ctx.fillStyle = hovered || onPhoto ? '#ffffff' : T.ink;
      ctx.fillText(g.name, sx, sy + gYOff);
    }

    ctx.restore();
  }

  // ── main render entry point ──
  function resizeCanvas(canvas, mapRect, cardOn) {
    const vw = root.innerWidth || Math.ceil(mapRect.width) || 1;
    const vh = root.innerHeight || Math.ceil(mapRect.height) || 1;
    const phone = vw <= 700;
    const left = phone ? 0 : -mapRect.left;
    const top = phone ? 0 : -mapRect.top;
    const cssW = Math.max(1, Math.round(phone ? mapRect.width : cardOn ? vw : Math.min(vw, mapRect.right)));
    const cssH = Math.max(1, Math.round(phone ? mapRect.height : vh));
    const ox = phone ? 0 : mapRect.left;
    const oy = phone ? 0 : mapRect.top;
    const dpr = clamp(root.devicePixelRatio || 1, 1, 3);
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));

    if (canvas._left !== left) {
      canvas.style.left = `${left}px`;
      canvas._left = left;
    }
    if (canvas._top !== top) {
      canvas.style.top = `${top}px`;
      canvas._top = top;
    }
    if (canvas._cssW !== cssW) {
      canvas.style.width = `${cssW}px`;
      canvas._cssW = cssW;
    }
    if (canvas._cssH !== cssH) {
      canvas.style.height = `${cssH}px`;
      canvas._cssH = cssH;
    }
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    return { cssW, cssH, ox, oy, dpr };
  }

  function render(canvas, scene) {
    if (!canvas || !scene) {
      return;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }
    const T = getTheme();
    const { cssW, cssH, ox, oy, dpr } = resizeCanvas(canvas, scene.mapRect, scene.cardOn);
    const { view, flags, photo, plates, beds, gardens } = scene;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    // 1. Farm photo sheet (shadow + paper backing + rounded photo slice)
    if (flags.onPhoto && photo && photo.w > 0 && photo.h > 0) {
      const px = ox + view.x;
      const py = oy + view.y;
      const pw = photo.w * view.z;
      const ph = photo.h * view.z;
      drawSheetShadow(ctx, px, py, pw, ph, cssW, cssH);

      const src = photoSource(flags.layout ? 'layout' : flags.dim ? 'dim' : 'none');
      const alpha = photo.opacity;
      if (alpha < 0.999 || !src) {
        ctx.save();
        ctx.fillStyle = T.paper;
        ctx.beginPath();
        ctx.roundRect(px, py, pw, ph, SHEET_RADIUS);
        ctx.fill();
        ctx.restore();
      }
      if (src) {
        const dx0 = Math.max(0, px);
        const dy0 = Math.max(0, py);
        const dx1 = Math.min(cssW, px + pw);
        const dy1 = Math.min(cssH, py + ph);
        if (dx1 > dx0 && dy1 > dy0) {
          const nw = src.naturalWidth || src.width;
          const nh = src.naturalHeight || src.height;
          const sx = ((dx0 - px) / pw) * nw;
          const sy = ((dy0 - py) / ph) * nh;
          const sw = ((dx1 - dx0) / pw) * nw;
          const sh = ((dy1 - dy0) / ph) * nh;
          const cornersIn = px > -8 || py > -8 || px + pw < cssW + 8 || py + ph < cssH + 8;
          ctx.save();
          if (cornersIn) {
            ctx.beginPath();
            ctx.roundRect(px, py, pw, ph, 8);
            ctx.clip();
          }
          if (alpha < 0.999) {
            ctx.globalAlpha = alpha;
          }
          ctx.drawImage(src, sx, sy, sw, sh, dx0, dy0, dx1 - dx0, dy1 - dy0);
          ctx.restore();
        }
      }
    }

    // 2. Garden plates + drop shadows
    if (plates && plates.length) {
      drawPlates(ctx, plates, view, ox, oy, cssW, cssH, flags.onPhoto, flags.layout, flags.moving);
    }

    // 3. Beds (base, hatch, fills, containers, wedges, row lines, edges)
    const visible = drawBeds(ctx, beds || [], view, ox, oy, cssW, cssH, flags);

    // 4. In-bed crop labels & lens figures
    drawBedLabels(ctx, visible, view, ox, oy, flags);

    // 5. Bed number tags
    drawBedTags(ctx, visible, view, ox, oy, flags);

    // 6. Garden name pills
    drawGardenLabels(ctx, gardens || [], view, ox, oy, cssW, cssH, flags);
  }

  function resetTheme() {
    colorCache.clear();
    theme = null;
    hatchPatterns.clear();
  }

  root.LRFMapDraw = {
    render,
    setPhoto,
    resetTheme,
  };
})(window);
