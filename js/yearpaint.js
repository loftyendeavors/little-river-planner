/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The picture behind the walk through the year (js/yearwalk.js): four painted lands, the wash from one to the next, and Scout walking in them.
 *
 * A land is one flat painting with a map beside it of what may move: red the sky, green the water, blue leaves and grass. Scout is one painting cut
 * at the joints (body, head, thigh, shank, foot) and bent live, so it is the same bird in every season: feet stay planted, the head holds
 * still and then goes, the crest follows late. Never paint Scout again for a scene; that makes another bird.
 *
 * Everything is measured in the painting's own units, WIDE by HIGH, whatever size the files are. Needs WebGL; without it create() gives null.
 *
 *   LRFYearPaint.LANDS                     each land: where Scout's feet go, how tall Scout is there, and the light
 *   LRFYearPaint.file(name)                the address of a picture
 *   LRFYearPaint.create(canvas)            -> null, or { draw(moment): false until its pictures are in, stride(land, tall), ask(name): fetch it ahead, lost() }
 *     moment { from, to, wash, x, face, step, go, t, dt, tall, rain, guest }
 *       from, to   the names of the lands, wash 0 to 1 between them
 *       x, face    where Scout stands and which way Scout looks, 1 to the right, -1 to the left, between them while turning, never 0; step: how many steps so far; go: 0 stands, 1 walks
 *       tall, rain 1 on a window too narrow for the whole land, 0 on a wide one; how hard it rains, 0 to 1
 *       guest      { kind, k }: an osprey, a bass or a tuna, k 0 to 1 through its passage
 */
(function (root) {
  'use strict';
  const WIDE = 3328, HIGH = 1536;
  const { cos, sin, PI, hypot, max, min, atan2, ceil, round } = Math, TURN = PI * 2;
  const mix = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => min(b, max(a, v)), ease = k => k * k * (3 - 2 * k);
  /**
   * walk: from where to where Scout walks, across. foot: the ground under the feet. tall: Scout's height, on a wide window and a narrow one.
   * side: what a window narrower than the painting looks at. mood: rain, sun through cloud, blown snow. lamp: where light glows, how far, how much.
   * shade: the color of the shadow side. dim: how much darker Scout is than in the painting, white: the same for the crest. rim: the light on the edge, from where.
   */
  const LANDS = {
    winter: { foot: 1366, tall: [780, 520], side: 0.6, mood: [0, 0, 1], lamp: [2530, 850, 330, 130], glow: [0.17, 0.10, 0.02], shade: [0.26, 0.36, 0.59], dim: 0.68, white: 0.9, rim: [1, 0.78, 0.44, 0.5], light: [0.93, -0.36] },
    spring: { foot: 1404, tall: [860, 610], side: 0.72, mood: [1, 1, 0], lamp: [2880, 790, 330, 130], glow: [0.16, 0.10, 0.02], shade: [0.27, 0.36, 0.48], dim: 0.88, white: 1, rim: [0.96, 0.87, 0.64, 0.42], light: [0.1, -1] },
    summer: { foot: 1372, tall: [540, 460], side: 0.5, mood: [0, 0, 0], lamp: [1672, 790, 210, 210], glow: [0.09, 0.02, 0.012], shade: [0.30, 0.20, 0.30], dim: 0.62, white: 0.8, rim: [0.94, 0.31, 0.21, 0.6], light: [0.4, -0.9] },
    fall: { foot: 1424, tall: [720, 510], side: 0.35, mood: [0, 0, 0], lamp: [2650, 850, 330, 130], glow: [0.05, 0.03, 0.02], shade: [0.36, 0.34, 0.41], dim: 0.95, white: 1, rim: [0.98, 0.81, 0.74, 0.35], light: [0.2, -0.98] }
  };
  const PIECES = ['body', 'head', 'drum', 'shank', 'foot'], GUESTS = ['osprey', 'bass', 'tuna'];
  const file = name => {
    const path = `pictures/year-${name}.webp`;
    return root.LRF_BUNDLED?.pictures?.[path] || path;   // the single offline file carries its pictures inside
  };

  // ── one step, in the units Scout was cut in (1664 square) ──
  const SHEET = 1664, GROUND = 1566, TALL = 1500;   // the sheet, the ground on it, and Scout's height there
  const REACH = 150, DOWN = 0.62, STRIDE = 2 * REACH / DOWN;   // half a step, the share of it a foot stands, how far a whole one goes
  const THIGH = 300, SHANK = 251, ANKLE = 1486, HIPS = [[806, 992], [748, 986]];   // the far hip stands a little behind and higher
  /** Where everything is at one moment: step counts whole steps, go is how much of a walk it is. */
  function gait(step, go) {
    const foot = part => {
      const p = part - Math.floor(part), down = p < DOWN, q = down ? 0 : (p - DOWN) / (1 - DOWN);
      if (down) return { down, p, x: mix(REACH, -REACH, p / DOWN), lift: 0, toe: clamp((p - 0.5) / 0.12, 0, 1) * 0.42 };
      return { down, p, x: mix(-REACH, REACH, ease(q)), lift: sin(PI * q) ** 0.9 * 84, toe: 0.42 * (1 - q) + 0.62 * sin(PI * clamp(q * 1.1, 0, 1)) };
    };
    const at = (step * 2 + 0.12) % 1, holds = at < 0.58, moves = (at - 0.58) / 0.42;
    const bob = (0.5 + 0.5 * cos(TURN * (step * 2 + 0.06))) * 20 * go;
    const head = [go * (holds ? mix(46, -46, at / 0.58) : mix(-46, 46, ease(moves))), holds ? 0 : -sin(PI * moves) * 13 * go];
    const legs = [foot(step), foot(step + 0.5)].map((f, i) => {
      const swing = f.down ? 0 : sin(PI * (f.p - DOWN) / (1 - DOWN)) * go, rest = i ? -14 : 14, toe = f.toe * go;
      const hip = [HIPS[i][0] - swing * 26, HIPS[i][1] + bob - swing * 84];
      let dx = HIPS[i][0] + 26 + mix(rest, f.x, go) - hip[0], dy = ANKLE - (i ? 14 : 0) - f.lift * go - toe * 16 - hip[1], far = hypot(dx, dy);
      const most = THIGH + SHANK - 3;
      if (far > most) [dx, dy, far] = [dx * most / far, dy * most / far, most];
      const a = (THIGH ** 2 - SHANK ** 2 + far * far) / (2 * far), out = Math.sqrt(max(0, THIGH ** 2 - a * a));
      return { down: f.down || go < 0.5, toe, hip, hock: [hip[0] + dx * a / far - dy / far * out, hip[1] + dy * a / far + dx / far * out], ankle: [hip[0] + dx, hip[1] + dy] };
    });
    return { bob, pitch: sin(TURN * (step * 2 + 0.2)) * 0.01 * go, head, legs };
  }
  /** The shank and the foot: the foot in narrow strips, so that the toes lie flat while they carry and hang while they swing. */
  function lowerLeg(g, leg, pic) {
    const [kx, ky] = leg.hock, [ax, ay] = leg.ankle, bow = leg.down ? 0 : clamp(leg.toe, 0, 1), up = leg.down ? leg.toe * 58 : 0, wide = 3;
    for (let i = 0; i < pic.foot.width; i += wide) {
      const d = i - 121, k = clamp(Math.abs(d) / (d > 0 ? 230 : 110), 0, 1), narrow = 1 - 0.34 * bow;
      const y = (d > 0 ? bow * 92 : bow * 46) * k * k + up * ease(clamp(d / 120, 0, 1)) * 0.62 + (d < 0 ? up * 0.35 * k : 0);
      g.drawImage(pic.foot, i, 0, wide, pic.foot.height, ax + d * narrow, ay - 46 + y, wide * narrow + 0.8, pic.foot.height);
    }
    g.save();
    g.translate(kx, ky);
    g.rotate(atan2(ay - ky, ax - kx) - atan2(SHANK, 14));
    g.drawImage(pic.shank, -87, -35);
    g.restore();
  }

  // ── the shaders ──
  const FLAT = 'attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = vec4(a.x * 2. - 1., 1. - a.y * 2., 0., 1.); }';
  const NOISE = `
    float h(vec2 q) { q = fract(q * vec2(123.34, 456.21)); q += dot(q, q + 45.32); return fract(q.x * q.y); }
    float n(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;
  // body or head, on a fine net, so that a neck can reach and a crest can trail
  const BEND = `precision highp float; attribute vec2 a; varying vec2 v; uniform vec2 head, late, sheet, off; uniform float bob, pitch, t, tail, isHead;
    void main() {
      v = a; vec2 p = a * ${SHEET}., q = p;
      float neck = isHead > .5 ? 1. : smoothstep(0., 1., (930. - p.y) / 330.) * smoothstep(840., 980., p.x); q += neck * head;
      if (isHead > .5) {
        vec2 w = p - vec2(1195., 440.); float r = length(w), an = atan(w.y, w.x);
        float crest = smoothstep(110., 560., r) * (1. - smoothstep(500., 540., p.y) * smoothstep(1040., 1100., p.x));
        q += crest * late + crest * vec2(sin(t * 1.9 + an * 2.3 + r * .008), cos(t * 1.5 + an * 3.1 + r * .006)) * vec2(11., 8.);
        q += smoothstep(520., 680., p.y) * smoothstep(1120., 1160., p.x) * late * .55;
      } else q += smoothstep(560., 300., p.x) * smoothstep(1000., 560., p.y) * vec2(-.35, 1.) * tail;
      vec2 z = q - vec2(790., 1000.); q = vec2(790., 1000.) + vec2(z.x * cos(pitch) - z.y * sin(pitch), z.x * sin(pitch) + z.y * cos(pitch)); q.y += bob;
      q = (q + off) / sheet; gl_Position = vec4(q.x * 2. - 1., 1. - q.y * 2., 0., 1.);
    }`;
  const FEATHERS = `precision highp float; varying vec2 v; uniform sampler2D pic; uniform float blink, isHead;
    void main() {
      vec4 c = texture2D(pic, v); vec2 e = v * ${SHEET}. - vec2(1193., 421.); float d = length(e * vec2(1., 1.12));
      if (isHead > .5 && d < 27. && blink > .02) c.rgb = mix(c.rgb, vec3(.27, .27, .32), step(e.y, mix(-26., 20., blink)) * smoothstep(27., 23., d));
      gl_FragColor = c;
    }`;
  const LIMB = `precision highp float; attribute vec2 a; varying vec2 v; uniform vec2 sheet, off, hip, along;
    void main() { v = a; vec2 p = a * vec2(260., 340.) - vec2(130., 0.); p = vec2(p.x * along.y + p.y * along.x, p.y * along.y - p.x * along.x) + hip + off; p /= sheet; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }`;
  const BOX = 'attribute vec2 a; varying vec2 v; uniform vec4 box; uniform vec2 sheet; void main() { v = a; vec2 p = (box.xy + a * box.zw) / sheet; gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.); }';
  const SHADED = 'precision highp float; varying vec2 v; uniform sampler2D pic; uniform float shade; void main() { vec4 c = texture2D(pic, v); gl_FragColor = vec4(c.rgb * shade, c.a); }';
  const PICTURE = `precision highp float; varying vec2 v; uniform sampler2D A, MA, B, MB, S, G;
    uniform vec4 view, viewB, lampA, lampB, box, rim, guest; uniform vec3 moodA, moodB, glowA, glowB, shade, turn; uniform vec2 light, line, sheet; uniform float grain, t, wash, reach, face, foot, dim, white;
    const vec2 Z = vec2(${WIDE}., ${HIGH}.);${NOISE}
    vec3 land(sampler2D P, sampler2D M, vec2 q, vec3 mood, vec4 lamp, vec3 glow, float wet) {
      vec3 m = texture2D(M, q / Z).rgb, c; vec2 d = vec2(0.);
      float gust = .45 + .55 * sin(q.x * .0016 - t * .7) * sin(t * .23 + 1.), near = smoothstep(860., 1300., q.y);
      d += m.b * vec2(sin(q.x * .011 + q.y * .02 - t * 1.7) * 4.5 + gust * 8. * sin(t * 1.1 + q.x * .004), sin(q.x * .017 + t * 1.3) * 2.);
      d += m.g * vec2(sin(q.y * mix(.42, .085, near) + t * 1.5 + sin(q.x * .006) * 2.) * mix(3., 5., near) + sin(q.y * .4 - t * 2.) * 2., 0.);
      c = texture2D(P, (q + d) / Z).rgb;
      if (m.r > .01) {   // the cloud is carried along and never slides off its place: two copies, each fading as the other comes
        vec2 flow = vec2(mix(26., 52., smoothstep(760., 0., q.y)), 0.) * m.r; float f = fract(t * .05), g = fract(f + .5);
        c = mix(texture2D(P, (q - flow * (f - .5) * 2.2) / Z).rgb, texture2D(P, (q - flow * (g - .5) * 2.2) / Z).rgb, abs(f - .5) * 2.);
      }
      c *= 1. + m.g * .12 * sin(q.y * .31 + q.x * .012 - t * 2.3) * sin(q.x * .021 + t * .9);
      if (mood.x > .01 && mood.y > .01) {   // rain: veils under the cloud, and thin pale lines close by; the rest of the light is held back
        float slope = q.x + q.y * .95, veil = smoothstep(.42, .8, n(vec2(slope * .0028 + t * .1, t * .05)) * .7 + n(vec2(slope * .012 + t * .2, 3.)) * .3);
        c = mix(c, vec3(.46, .53, .60), veil * m.r * smoothstep(380., 520., q.y) * smoothstep(800., 600., q.y) * .7 * mood.x); c *= 1. - .16 * mood.x;
        for (int i = 0; i < 3; i++) {
          float k = float(i), w = 92. - k * 22., x = q.x + q.y * .26, col = floor(x / w), s = h(vec2(col, k * 7.)), y = q.y / (900. - k * 140.) - t * (1.9 - k * .32) - s * 7., by = abs(fract(x / w) - .25 - .5 * s) * w, len = .16 + .1 * s;
          c = mix(c, vec3(.80, .84, .84), smoothstep(max(1.7 - .35 * k, grain * 1.1), .3, by) * smoothstep(0., .02, fract(y)) * smoothstep(len, len * .5, fract(y)) * step(.45, h(vec2(col, floor(y)))) * (.42 - .1 * k) * mood.x);
        }
      }
      if (mood.y > .01) {   // sun finds a gap in the cloud and crosses the marsh
        float side = mix(3500., 500., fract(t * .024)) - (q.y - 900.) * .7, gap = smoothstep(760., 0., abs(q.x - side + 260. * (n(q * .002) - .5))) * smoothstep(800., 850., q.y) * smoothstep(1420., 900., q.y);
        c += c * vec3(.95, .66, .20) * gap * (1. - m.g) * sin(3.1416 * fract(t * .024)) * mood.y * (1. - mood.x);
      }
      if (mood.z > .01) {   // loose snow blown low over the ground, in long streaks
        float ground = smoothstep(800., 1060., q.y), blown = 0.;
        for (int i = 0; i < 3; i++) { float k = float(i); vec2 w = vec2(q.x * (.0034 - k * .0008) - t * (.95 + k * .5), (q.y + 34. * sin(q.x * .0021 + t * .35 + k * 2.)) * (.085 - k * .018) + k * 17.); blown += smoothstep(.60, .86, n(w) * .62 + n(w * vec2(2.7, 2.1) + 5.) * .38) * (.5 - .1 * k); }
        float puff = smoothstep(.30, .75, n(vec2(q.x * .0011 - t * .42, q.y * .0032 + t * .05)));
        c = mix(c, vec3(.82, .88, .96), mood.z * ground * min(1., blown) * puff * .62 * smoothstep(.10, .34, dot(c, vec3(.3, .59, .11))));
      }
      vec2 g = (q - lamp.xy) / lamp.zw; c += exp(-dot(g, g) * 1.2) * glow * (.5 + .5 * sin(t * .8));
      return c;
    }
    vec4 scout(vec2 p) { vec2 u = (p - box.xy) / box.zw; u.x = .5 + (u.x - .5) / face; if (u.x < 0. || u.y < 0. || u.x > 1. || u.y > 1.) return vec4(0.); return texture2D(S, vec2(u.x, 1. - u.y) * sheet); }
    vec4 visitor(vec2 p) { vec2 z = p - guest.xy; z = vec2(z.x * turn.x + z.y * turn.y, z.y * turn.x - z.x * turn.y); z = z / guest.zw + .5; if (z.x < 0. || z.y < 0. || z.x > 1. || z.y > 1.) return vec4(0.); return texture2D(G, z); }
    void main() {
      vec2 q = (view.xy + v * view.zw) * Z, qB = (viewB.xy + v * viewB.zw) * Z; float wet = 0., on = 0.; vec3 c;
      if (wash > 0.) {   // the next season runs out over the ground from where Scout stands
        vec2 w = (q - vec2(box.x + box.z * .5, foot)) / Z.y; float far = length(w * vec2(1., 1.25)) + n(w * 2.3 + 4.) * .34 + n(w * vec2(5., 8.) + 9.) * .13 + n(w * vec2(16., 46.) + 2.) * .05 + n(w * vec2(60., 190.)) * .018, edge = wash * (reach + .62);
        on = smoothstep(edge, edge - .02, far); float ring = smoothstep(edge - .075, edge - .012, far) * on;
        c = on >= 1. ? vec3(0.) : land(A, MA, q, moodA, lampA, glowA, 0.); if (on > 0.) c = mix(c, land(B, MB, qB, moodB, lampB, glowB, 0.), on); c *= 1. - .3 * ring;
      } else c = land(A, MA, q, moodA, lampA, glowA, 0.);
      wet = mix(texture2D(MA, q / Z).g, texture2D(MB, qB / Z).g, on) * smoothstep(1130., 1180., q.y) * line.y;
      if (guest.z > 0.) {   // what lives here goes behind Scout; a fish is cut off where the water begins
        vec4 g = visitor(q); float over = line.x > 0. ? smoothstep(line.x + 3., line.x - 3., q.y + 5. * sin(q.x * .05 + t * 3.)) : 1.; g *= over * turn.z; c = mix(c, g.rgb / max(g.a, .01) * mix(vec3(1.), shade * 2.1, .45), g.a);
        if (line.x > 0.) { vec2 r = (q - vec2(guest.x, line.x)) / vec2(guest.z * .5, guest.z * .07); float a = length(r), foam = smoothstep(1., .55, a) * smoothstep(.2, .55, a) * smoothstep(.45, .7, n(q * vec2(.03, .11) + vec2(t * .8, -t * 1.5))); c = mix(c, vec3(.86, .92, .92), foam * .8 * turn.z); }
      }
      if (wet > .01 && q.y > foot - 26.) { vec4 r = scout(vec2(q.x + sin(q.y * .13 + t * 2.) * (q.y - foot) * .03, 2. * foot - q.y - 8.)); float k = wet * r.a * .8 * smoothstep(foot - 26., foot + 4., q.y); c = mix(c, r.rgb / max(r.a, .01) * .5 + shade * .12, k); }
      vec2 under = (q - vec2(box.x + box.z * .5, foot - box.w * .004)) / vec2(box.w * .33, box.w * .036); c *= 1. - .5 * exp(-dot(under, under) * 1.6) * (1. - wet * .65);
      vec4 b = scout(q);
      if (b.a > .004) {
        vec3 k = b.rgb / b.a; float l = dot(k, vec3(.33)), pale = smoothstep(.36, .56, l), red = clamp((k.r - k.g * 1.6 - .1) * 5., 0., 1.);
        k = mix(mix(k, l * shade / dot(shade, vec3(.33)), .5 * (1. - pale) + .16) * mix(dim, white, pale), k * (.5 + .5 * dim), red);
        vec2 to = light * box.w * .0045; float open = clamp(b.a - scout(q + to).a, 0., 1.) * .8 + clamp(b.a - scout(q + to * 2.4).a, 0., 1.) * .4;
        k += open * (.35 + .65 * n(q * vec2(.13, .19))) * (1. - pale) * (1. - red) * rim.rgb * rim.a;
        c = mix(c, k, b.a);
      }
      gl_FragColor = vec4(c, 1.);
    }`;

  function create(canvas) {
    const how = { alpha: false, antialias: false }, newer = canvas.getContext('webgl2', how), gl = newer || canvas.getContext('webgl', how);
    if (!gl) return null;
    function program(vertex, fragment) {
      const p = gl.createProgram();
      for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const s = gl.createShader(kind);
        gl.shaderSource(s, text);
        gl.compileShader(s);
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'a');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
      const at = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
        const { name } = gl.getActiveUniform(p, i);
        at[name] = gl.getUniformLocation(p, name);
      }
      return { p, at };
    }
    const whole = program(FLAT, PICTURE), bent = program(BEND, FEATHERS), limb = program(LIMB, SHADED), boxed = program(BOX, SHADED);
    if (!whole || !bent || !limb || !boxed) return null;
    const set = (prog, values) => {
      for (const [name, value] of Object.entries(values)) {
        const at = prog.at[name];
        if (at == null) continue;
        if (typeof value === 'number') gl.uniform1f(at, value);
        else gl[`uniform${value.length}f`](at, ...value);
      }
    };
    const texture = () => {
      const x = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, x);
      for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
      return x;
    };
    const bind = (prog, name, tex, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(prog.at[name], unit);
    };
    const pictures = new Map();
    /** A picture, asked for the first time it is needed. clear: it has edges, which are kept clean by carrying their color times their share. */
    function picture(name, clear) {
      if (pictures.has(name)) return pictures.get(name);
      const one = { image: new Image(), tex: texture(), ready: false };
      pictures.set(name, one);
      one.image.onload = () => {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, one.tex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!clear);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, one.image);
        if (clear && newer) {   // Scout is drawn far smaller than painted: without smaller copies the feathers' edges break up
          gl.generateMipmap(gl.TEXTURE_2D);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        }
        one.ready = true;
      };
      one.image.src = file(name);
      return one;
    }
    const square = gl.createBuffer(), net = gl.createBuffer(), order = gl.createBuffer(), N = 56, points = [], index = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) points.push(i / N, j / N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * (N + 1) + i;
      index.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, square);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, net);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    const use = (prog, buffer) => {
      gl.useProgram(prog.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    };
    // Scout's own sheet, a little narrower than the one Scout was cut on, and the canvas the lower legs are drawn on
    const OFF = [-60, -20], OWN = [1500, 1664], FINE = 0.72, own = texture(), frame = gl.createFramebuffer(), ow = round(OWN[0] * FINE), oh = round(OWN[1] * FINE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ow, oh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, own, 0);
    const legs = document.createElement('canvas'), g = legs.getContext('2d'), legTex = texture(), LEG = [300, 980, 1100, 720];
    [legs.width, legs.height] = [LEG[2], LEG[3]];
    const crest = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0 };   // a loose thing on a spring
    let dead = false;
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      dead = true;
    });

    /** Scout on that sheet, over the first `share` of it: no larger than Scout is on the window. */
    function drawScout({ step, go, t, dt }, share) {
      const now = gait(step, go), hx = now.head[0], hy = now.head[1] + now.bob, parts = ceil(max(dt, 0.001) / 0.008);
      for (let i = 0; i < parts; i++) {
        const h = dt / parts, k = i / parts, x = mix(crest.px, hx, k), y = mix(crest.py, hy, k);
        crest.vx += ((x - crest.x) * 230 - crest.vx * 13) * h;
        crest.vy += ((y - crest.y) * 230 - crest.vy * 13) * h;
        crest.x += crest.vx * h;
        crest.y += crest.vy * h;
      }
      [crest.px, crest.py] = [hx, hy];
      const pic = Object.fromEntries(PIECES.map(name => [name, picture(`scout-${name}`, true)]));
      if (!PIECES.every(name => pic[name].ready)) return false;
      const blink = t % 4.7 > 4.52 ? sin(PI * (t % 4.7 - 4.52) / 0.18) : 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
      gl.viewport(0, 0, round(ow * share), round(oh * share));
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const legOf = far => {
        const leg = now.legs[far], dx = leg.hock[0] - leg.hip[0], dy = leg.hock[1] - leg.hip[1], long = hypot(dx, dy), lean = atan2(dx, dy);
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, LEG[2], LEG[3]);
        g.setTransform(1, 0, 0, 1, -LEG[0], -LEG[1]);
        lowerLeg(g, leg, { shank: pic.shank.image, foot: pic.foot.image });
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, legTex);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, legs);
        use(boxed, square);
        set(boxed, { box: [LEG[0] + OFF[0], LEG[1] + OFF[1], LEG[2], LEG[3]], sheet: OWN, shade: far ? 0.5 : 0.72 });
        bind(boxed, 'pic', legTex, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        use(limb, square);
        set(limb, { sheet: OWN, off: OFF, hip: [leg.hip[0] - dx / long * 8, leg.hip[1] - dy / long * 8], along: [sin(lean), cos(lean)], shade: far ? 0.62 : 1 });
        bind(limb, 'pic', pic.drum.tex, 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const part = (name, isHead) => {
        use(bent, net);
        set(bent, { sheet: OWN, off: OFF, head: now.head, late: [clamp((crest.x - hx) * 1.15, -62, 62), clamp((crest.y - hy) * 1.1, -30, 30)], bob: now.bob, pitch: now.pitch, t, tail: sin(TURN * (step * 2 + 0.35)) * 7 * go, blink, isHead });
        bind(bent, 'pic', pic[name].tex, 0);
        gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0);
      };
      legOf(1);
      part('body', 0);
      legOf(0);
      part('head', 1);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return true;
    }

    /** What part of a painting a window shows, as shares of it: all of it where it can, and on a narrow window what is round Scout. */
    function viewOf(land, x, narrow) {
      const shape = canvas.width / canvas.height, own = WIDE / HIGH;
      if (shape > own) return [0, (1 - own / shape) * 0.72, 1, own / shape];
      const wide = shape / own, middle = clamp(x / WIDE - wide * 0.5, 0, 1 - wide);
      return [mix((1 - wide) * land.side, middle, narrow), 0, wide, 1];
    }
    /** The passage of what lives here: where it is, how large, how it leans, and where the water cuts it off. */
    function visit({ kind, k }, x, narrow) {
      const one = GUESTS.includes(kind) ? picture(kind, true) : null;
      if (!one || !one.ready || k <= 0 || k >= 1) return null;
      const part = one.image.height / one.image.width, fade = min(1, k * 12, (1 - k) * 12);
      if (kind === 'osprey') {
        const wide = mix(600, 420, narrow), lean = 0.10 * sin(k * TURN * 1.5);
        return { across: mix(-0.2, 1.2, k), y: 500 - 90 * sin(k * PI) + 26 * sin(k * TURN * 2), wide, high: wide * part * (1 + 0.05 * sin(k * TURN * 7)), lean, fade, line: 0 };
      }
      // out in the bay, on the side of Scout that has more of it on a wide window, and over Scout's head on a narrow one; the tuna in front of the low sun
      const [middle, line, rise, wide] = kind === 'bass' ? [mix(x < 1560 ? x + 600 : max(1000, x - 760), x - 130, narrow), 812, 190, 330] : [mix(1672, clamp(x + 130, 1540, 1800), narrow), 850, 200, 320];
      return { x: middle + wide * (k - 0.5) * 1.1, y: line + wide * 0.32 - sin(k * PI) * (rise + wide * 0.32), wide, high: wide * part, lean: mix(-0.75, 0.75, k), fade: 1, line };
    }
    function draw(m) {
      if (dead) return false;
      const from = LANDS[m.from], to = LANDS[m.to] || from, a = picture(m.from), aMap = picture(`${m.from}-moves`), b = m.to ? picture(m.to) : a, bMap = m.to ? picture(`${m.to}-moves`) : aMap;
      if (!a.ready || !aMap.ready) return false;
      const k = b.ready && bMap.ready ? m.wash : 0, both = name => (Array.isArray(from[name]) ? from[name].map((v, i) => mix(v, to[name][i], k)) : mix(from[name], to[name], k));
      const tall = mix(both('tall')[0], both('tall')[1], m.tall), scale = tall / TALL, foot = both('foot'), view = viewOf(from, m.x, m.tall), viewB = viewOf(to, m.x, m.tall);
      // the pieces stand a little left of the middle of their sheet: the feet are what is put at x, whichever way Scout looks
      const box = [m.x - OWN[0] * scale / 2 - (795 + OFF[0] - OWN[0] / 2) * scale * m.face, foot - (GROUND + OFF[1]) * scale, OWN[0] * scale, OWN[1] * scale];
      const grain = view[2] * WIDE / canvas.width, share = min(1, box[3] / grain / oh * 1.1);
      if (!drawScout(m, share)) return false;
      let reach = 0;
      for (const x of [view[0], view[0] + view[2]]) for (const y of [view[1], view[1] + view[3]]) reach = max(reach, hypot(x * WIDE - m.x, (y * HIGH - foot) * 1.25) / HIGH);
      const guest = m.guest && visit(m.guest, m.x, m.tall), rain = m.rain || 0, mood = land => [land.mood[0] * rain, land.mood[1], land.mood[2]];
      if (guest && guest.across !== undefined) guest.x = (view[0] + view[2] * guest.across) * WIDE;
      gl.viewport(0, 0, canvas.width, canvas.height);
      use(whole, square);
      bind(whole, 'A', a.tex, 0);
      bind(whole, 'MA', aMap.tex, 1);
      bind(whole, 'B', k > 0 ? b.tex : a.tex, 2);
      bind(whole, 'MB', k > 0 ? bMap.tex : aMap.tex, 3);
      bind(whole, 'S', own, 4);
      bind(whole, 'G', guest ? picture(m.guest.kind, true).tex : own, 5);
      set(whole, { view, viewB: k > 0 ? viewB : view, t: m.t, grain, sheet: [round(ow * share) / ow, round(oh * share) / oh], wash: k, reach, box, face: m.face, foot, moodA: mood(from), moodB: mood(to), lampA: from.lamp, lampB: to.lamp, glowA: from.glow, glowB: to.glow,
        shade: both('shade'), dim: both('dim'), white: both('white'), rim: both('rim'), light: both('light'), guest: guest ? [guest.x, guest.y, guest.wide, guest.high] : [0, 0, 0, 0], turn: guest ? [cos(guest.lean), sin(guest.lean), guest.fade] : [1, 0, 0], line: [guest ? guest.line : 0, (m.from === 'spring' ? 1 - k : 0) + (m.to === 'spring' ? k : 0)] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return true;
    }
    /** How far one step takes Scout across a land, in the painting's units. */
    const stride = (name, tall) => STRIDE * mix(...LANDS[name].tall, tall) / TALL;
    return { draw, stride, lost: () => dead, ask: name => picture(name, GUESTS.includes(name)) };
  }
  root.LRFYearPaint = { LANDS, WIDE, HIGH, file, create };
})(window);
