/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The picture behind the sign-in page, moving (docs/design/sign-in/round-5): four renders of one modeled farm at dawn, midday, dusk and night, and
 * two small maps that say how far away each part is and what it is, so that the water runs, the wind crosses the crops, the mist drifts and the
 * light changes. Drawn on the graphics card; where there is none, the page shows one of the pictures standing still.
 *
 *   LRFSignInFilm(canvas, { time, still, src(shape, name), ready(), fail() }) -> { ok, enter(), stop(), info() }
 *       time     'morning', 'midday', 'evening' or 'night'; still: nothing moves
 *       src      the address of a picture: shape 'wide' or 'tall'; name 'dawn', 'day', 'dusk', 'night', or a map, 'a' or 'b'
 *       enter()  the flight to the greenhouses, as the farm opens
 *
 * SHAPE is where the camera, the boat and the houses stand in the model (docs/design/sign-in/round-5/farm.py): they move together or not at all.
 */
(function (root) {
  'use strict';
  function film(canvas, opt) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return { ok: false };
    const VS = '#version 300 es\nin vec2 p;out vec2 v;void main(){v=p*.5+.5;gl_Position=vec4(p,0,1);}';
    const FS = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform sampler2D A,B,mapA,mapB;uniform float T,mixT,lift,fly,calm,asp,tall;uniform vec2 crop,off,mouse,res;uniform vec3 cam,fw,rt,up;uniform vec2 lens;uniform vec4 La,Lb;uniform vec3 Ma,Mb,boat,house;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+17.1;a*=.5;}return s;}
vec3 ray(vec2 q){return normalize(fw+rt*(q.x-.5)*2.*lens.x+up*(q.y-.5)*2.*lens.y);}
vec4 pic(vec2 q){q=vec2(q.x,1.-q.y);return mix(texture(A,q),texture(B,q),mixT);}
vec3 soft(vec2 q,float l){q=vec2(q.x,1.-q.y);return mix(textureLod(A,q,l).rgb,textureLod(B,q,l).rgb,mixT);}
float gull(vec2 q,vec2 c,float s,float ph){q=(q-c)*vec2(asp,1.)/s;float x=abs(q.x+.12*q.y),fl=mix(.30,sin(T*6.+ph)*.55,smoothstep(.1,.5,sin(T*.6+ph*2.)));
 float bend=fl*(x<.45?x*1.25:.5625-(x-.45)*.55*sign(fl+.2)*.9);float th=.085*(1.-x)+.012;float wing=smoothstep(th+.05,th-.02,abs(q.y-bend))*step(x,1.);float body=smoothstep(.30,.16,length((q-vec2(0.,-.02))*vec2(2.4,2.2)));return max(wing,body);}
void main(){
 vec2 q=off+v*crop;float grow=1.+lift*.10;                         // the page's window onto the picture
 vec2 ctr=mix(off+crop*.5,house.xy,fly);q=ctr+(q-ctr)*(1./grow)*(1.-fly*.62);
 q=clamp(q,.001,.999);
 // near things slide a little further than far ones
 float d=texture(mapA,vec2(q.x,1.-q.y)).r;vec2 look=mouse*.011+vec2(sin(T*.13),cos(T*.17)*.5)*.0035*calm;
 for(int i=0;i<3;i++){d=texture(mapA,vec2(q.x+look.x*(d-.16),1.-q.y-look.y*(d-.16))).r;}
 q+=look*(d-.16);q=clamp(q,.002,.998);
 vec2 mq=vec2(q.x,1.-q.y);vec3 a=texture(mapA,mq).rgb,b=texture(mapB,mq).rgb;float dist=24./max(a.r,.004),z=a.g*16.;vec3 rd=ray(q);
 float wd=rd.z<-.0005?min(-cam.z/rd.z,60000.):60000.;                   // where this ray meets the water
 vec3 pw=cam+rd*wd,pl=cam+rd*dist;float W=b.r;vec2 s=q;
 // a gust travels over the fields from the bay
 vec2 wv=pl.xy*vec2(.016,.022)-T*vec2(.085,-.06);float gust=smoothstep(.30,.80,fb(wv));float sway=sin(pl.x*.55+pl.y*.4-T*1.05+n(pl.xy*.3)*3.);
 s+=vec2(sway*(.3+gust),sway*.22*gust)*b.g*a.r*.0021*calm*(1.-W);
 // running water: small cross waves far out, a slow current in the river
 float near=clamp(70./wd,.0,1.);near*=near;vec2 wp=pw.xy;vec2 wq=vec2(wp.x*.34,wp.y*.9)*mix(.12,1.,near);
 float r1=fb(wq+vec2(T*.10,T*.34)),r2=fb(wq*1.9-vec2(T*.22,-T*.16)+9.);vec2 rip=vec2(r1-r2,r1+r2-.95)*smoothstep(1200.,500.,wd);
 float keep=1.-smoothstep(2.6,1.2,length((q-boat.xy)*vec2(asp,1.))/boat.z);s+=rip*W*keep*vec2(.0045,.0085)*(.14*smoothstep(800.,350.,wd)+.90*near)*calm;
 // the boat rides the current
 vec2 bd=(q-boat.xy)*vec2(asp,1.);float bw=smoothstep(2.1,1.05,length(bd)/boat.z);vec2 dr=vec2(sin(T*.21)*.0026+sin(T*1.1)*.0005,cos(T*.21)*.0034+sin(T*1.4)*.0007)*calm;s-=dr*bw;
 s=clamp(s,.003,.997);vec3 c=pic(s).rgb;
 // contrast-adaptive sharpening, after FSR's last step: strongest in soft detail, none where it would ring
 {vec2 px=crop/res*.8;vec3 n1=pic(s+vec2(0.,px.y)).rgb,n2=pic(s-vec2(0.,px.y)).rgb,n3=pic(s+vec2(px.x,0.)).rgb,n4=pic(s-vec2(px.x,0.)).rgb,lo=min(min(n1,n2),min(n3,n4)),hi=max(max(n1,n2),max(n3,n4));
 vec3 l0=-lo/(4.*hi+1e-4),l1=(1.-hi)/(4.*lo-4.-1e-4);vec3 l2=max(l0,l1);float k=clamp(max(l2.r,max(l2.g,l2.b)),-.1875,0.)*.62*(1.-W*.7);c=clamp((c+(n1+n2+n3+n4)*k)/(1.+4.*k),0.,1.);}vec4 L=mix(La,Lb,mixT);vec3 M=mix(Ma,Mb,mixT);
 // glints where the ripples face the sun
 float sp=pow(max(r1*r2*3.1-.42,0.),3.)*smoothstep(500.,200.,wd);float side=exp(-max(q.x-.02,0.)*2.1);float bay=smoothstep(130.,320.,wd);
 vec2 gq=vec2(q.x*asp*210.,q.y*560.);float tw=smoothstep(.80,.99,n(gq+vec2(T*.5,0.))*(.62+.5*n(gq*.31-vec2(T*.8,T*.3))))*bay*smoothstep(900.,420.,wd)*smoothstep(.35,.7,fb(vec2(q.x*9.-T*.03,q.y*50.)));
 c+=L.rgb*W*(sp*.30*near+tw*.42*side)*L.a*(1.-bw);
 float ring=0.;vec2 rb=(q-boat.xy-dr)*vec2(asp,2.1);float rr=length(rb)/boat.z;ring=smoothstep(.06,.0,abs(fract(rr*.9-T*.12)-.5)*.5)*smoothstep(2.4,.8,rr)*smoothstep(.55,.9,rr);c+=L.rgb*ring*W*.045;
 // leaves turning over in the gust
 float lum=dot(c,vec3(.3,.6,.1));c*=1.+(gust-.4)*b.g*.18*calm*L.a;
 // drifting shadow of clouds, by day
 float sh=smoothstep(.45,.62,fb(pl.xy*.011+vec2(-T*.022,T*.012)));c*=1.-(1.-W)*sh*M.y*.36*smoothstep(300.,170.,dist);c*=1.+M.y*.24;
 // the houses breathe light
 c*=1.+b.b*M.z*(.05*sin(T*.9)+.03*sin(T*2.3+q.x*40.));
 // bright things spill their light softly, lamps at night most of all
 vec3 g0=soft(q,2.5),g1=soft(q,4.),g2=soft(q,5.5),g3=soft(q,7.);float dk=1.-L.a;
 const vec3 Y=vec3(.3,.59,.11);vec3 hi=g1*smoothstep(.34,.80,dot(g1,Y))*.30+g2*smoothstep(.30,.72,dot(g2,Y))*.30+g3*smoothstep(.24,.62,dot(g3,Y))*.34;hi*=mix(vec3(1.),L.rgb,.55)*L.a;c=1.-(1.-min(c,1.))*(1.-min(hi,.8));
 float warm=clamp((g2.r-g2.b)*6.,0.,1.);c+=(max(g0-.30,0.)*.35+max(g1-.20,0.)*.50+max(g2-.12,0.)*vec3(1.15,.86,.5)*.70+max(g3-.045,0.)*vec3(1.2,.74,.34)*1.35)*dk*dk*1.0*warm*(1.+.05*sin(T*.6));
 c=mix(c,1.-(1.-c)*(1.-g1*.40),.20*L.a);c=min(c,.74)+.26*(1.-exp(-max(c-.74,0.)/.26));                          // a slight softness over all of it
 // mist: thick over the river and the low ground, thin on the hill
 vec3 P=mix(pl,pw,W);float gd=mix(dist,wd,W);vec2 mp=P.xy*vec2(.016,.024);float mist=smoothstep(.26,.72,fb(mp+vec2(T*.030,-T*.012)+.8*fb(mp*1.7-T*.02)));
 mist=mix(mist,.0,smoothstep(280.,620.,gd));
 float low=exp(-max(mix(z,.0,W),0.)*.42),far=1.-exp(-max(gd-70.,0.)*.0011);
 float m=clamp((mist*low*smoothstep(60.,150.,gd)*1.05+far*.40)*M.x,0.,.86);if(rd.z>-.0005)m=mix(.16,.40,tall)*M.x*exp(-max(rd.z,0.)*30.);
 vec3 mc=L.rgb;mc=mc*mix(.62,1.,exp(-q.x*1.5));c=mix(c,mc,m);
 c+=L.rgb*L.rgb*exp(-length((v-vec2(-.05,1.02))*vec2(1.2,1.))*2.6)*.34*L.a*(1.-M.y*.7);c=mix(c,c*c*(3.-2.*c),.18);
 // gulls
 for(int i=0;i<3;i++){float k=float(i),t=fract(T*.012+.38+k*.035);vec2 g=vec2(-.1+t*1.25+.01*sin(T*.3+k),mix(.70,.665,tall)+.14*t+.03*sin(t*6.+k)-.035*k*(1.-.5*k));float gg=gull(q,g,mix(.0135,.0105,tall)*(1.-.12*k),k*1.7);c=mix(c,mix(vec3(.96,.95,.90),L.rgb,.35)*mix(.45,1.,L.a),gg*.92*calm*step(.4,L.a));}
 // the last of the light catches the lens on the way in
 float k9=smoothstep(.35,1.,fly);c+=vec3(1.,.74,.40)*exp(-length((v-.5)*vec2(1.3,1.))*(6.-4.*k9))*k9*1.05;
 vec2 e=v-.5;c*=1.-dot(e,e)*.38*(1.-fly);
 c+=(h(gl_FragCoord.xy+fract(T)*61.)-.5)/255.;o=vec4(c,1);}`;
    const sh = (t, s) => {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x));
      return x;
    };
    let P;
    try {
      P = gl.createProgram();
      gl.attachShader(P, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS));
      gl.linkProgram(P);
      if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(P));
    } catch (e) {
      console.error(e);
      return { ok: false };
    }
    gl.useProgram(P);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(P, 'p');
    gl.enableVertexAttribArray(lp);
    gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    const U = k => gl.getUniformLocation(P, k),
      u = {};
    for (const k of [
      'A',
      'B',
      'mapA',
      'mapB',
      'T',
      'mixT',
      'lift',
      'fly',
      'calm',
      'asp',
      'tall',
      'crop',
      'off',
      'mouse',
      'res',
      'cam',
      'fw',
      'rt',
      'up',
      'lens',
      'La',
      'Lb',
      'Ma',
      'Mb',
      'boat',
      'house'
    ])
      u[k] = U(k);
    gl.uniform1i(u.A, 0);
    gl.uniform1i(u.B, 1);
    gl.uniform1i(u.mapA, 2);
    gl.uniform1i(u.mapB, 3);
    // light: the color of mist and glints and how strong; then mist, cloud shadow, house glow
    const LIGHT = {
      morning: [
        [1, 0.86, 0.66, 1],
        [0.62, 0.12, 1]
      ],
      midday: [
        [0.86, 0.95, 0.94, 0.75],
        [0.22, 1, 0]
      ],
      evening: [
        [0.93, 0.62, 0.5, 0.55],
        [0.42, 0, 1]
      ],
      night: [
        [0.18, 0.36, 0.44, 0.3],
        [0.45, 0, 1]
      ]
    };
    const FILE = { morning: 'dawn', midday: 'day', evening: 'dusk', night: 'night' },
      SHAPE = {
        wide: { w: 16, h: 9, cam: [0, -46, 36], at: [12, 60, 9], lens: 32, boat: [0.45, 0.199, 0.034], house: [0.8, 0.535], focus: [0.6, 0.42] },
        tall: { w: 1, h: 2.17, cam: [6, -46, 36], at: [27, 60, 5], lens: 44, boat: [0.246, 0.405, 0.03], house: [0.74, 0.533], focus: [0.62, 0.6] }
      };
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = a => {
        const l = Math.hypot(...a);
        return a.map(x => x / l);
      };
    let shape = '',
      tex = {},
      when = opt.time,
      from = when,
      mixAt = 1,
      mixGo = null,
      flyT = 0,
      flyGo = 0,
      lift = 1,
      run = true,
      raf = 0,
      mouse = [0, 0],
      aim = [0, 0],
      scale = 1,
      slow = 0,
      frames = 0,
      last = 0,
      shown = false,
      clock = 0,
      dead = false;
    const load = (key, src) =>
      (tex[key] ||= (() => {
        const o = { t: gl.createTexture(), ok: false };
        o.p = new Promise((yes, no) => {
          const i = new Image();
          i.onload = async () => {
            try {
              await i.decode();
            } catch {}
            gl.activeTexture(gl.TEXTURE4);
            gl.bindTexture(gl.TEXTURE_2D, o.t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, i);
            gl.generateMipmap(gl.TEXTURE_2D);
            for (const [k, v] of [
              [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
              [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
              [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
              [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
            ])
              gl.texParameteri(gl.TEXTURE_2D, k, v);
            o.ok = true;
            yes();
          };
          i.onerror = no;
          i.src = src;
        });
        return o;
      })());
    const pic = w => load(shape + w, opt.src(shape, FILE[w])),
      maps = () => [load(shape + '-a', opt.src(shape, 'a')), load(shape + '-b', opt.src(shape, 'b'))];
    const ease = x => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
    function size() {
      const r = canvas.getBoundingClientRect(),
        dpr = Math.min(devicePixelRatio || 1, 2) * scale;
      canvas.width = Math.max(2, Math.round(r.width * dpr));
      canvas.height = Math.max(2, Math.round(r.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const s = r.width / r.height < 0.95 ? 'tall' : 'wide';
      if (s !== shape) {
        shape = s;
        begin();
      }
    }
    function begin() {
      const w = when,
        s = shape;
      shown = false;
      Promise.all([pic(w).p, ...maps().map(m => m.p), opt.still || w === 'night' ? 0 : pic('night').p])
        .then(() => {
          if (s !== shape) return;
          shown = true;
          opt.ready?.();
          if (opt.still || w === 'night') {
            from = when;
            mixAt = 1;
            mixGo = null;
          } else {
            from = 'night';
            mixAt = 0;
            mixGo = { s: performance.now() + 250, d: 4200 };
          }
          liftFrom = performance.now();
          if (opt.still) draw(0);
          wake();
        })
        .catch(() => opt.fail?.());
    }
    let liftFrom = 0;
    function draw(now) {
      if (!shown) return;
      const S = SHAPE[shape],
        W = canvas.width / canvas.height,
        R = S.w / S.h;
      let cw = 1,
        ch = 1;
      if (W > R) ch = R / W;
      else cw = W / R;
      const fx = S.focus[0],
        fy = S.focus[1];
      if (mixGo) {
        const k = (now - mixGo.s) / mixGo.d;
        mixAt = ease(k);
        if (k >= 1) {
          mixGo = null;
          mixAt = 1;
          from = when;
        }
      }
      lift = opt.still ? 0 : Math.pow(1 - Math.min(1, Math.max(0, (now - liftFrom) / 6500)), 3);
      if (flyGo) flyT = Math.min(1, (now - flyGo) / 1250);
      mouse = mouse.map((m, i) => m + (aim[i] - m) * 0.05);
      const a = pic(from),
        b = pic(when),
        m = maps();
      [a, b, ...m].forEach((x, i) => {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, x.t);
      });
      const f = unit(S.at.map((x, i) => x - S.cam[i])),
        r = unit(cross(f, [0, 0, 1])),
        up = cross(r, f),
        lx = 18 / S.lens,
        ly = (lx * S.h) / S.w;
      gl.uniform1f(u.T, opt.still ? 8 : clock + 20);
      gl.uniform1f(u.mixT, mixAt);
      gl.uniform1f(u.lift, lift);
      gl.uniform1f(u.fly, flyT * flyT * (3 - 2 * flyT));
      gl.uniform1f(u.calm, opt.still ? 0 : 1);
      gl.uniform1f(u.asp, R);
      gl.uniform1f(u.tall, shape === 'tall' ? 1 : 0);
      gl.uniform2f(u.crop, cw, ch);
      gl.uniform2f(u.off, (1 - cw) * fx, (1 - ch) * fy);
      gl.uniform2f(u.mouse, ...mouse);
      gl.uniform2f(u.res, canvas.width, canvas.height);
      gl.uniform3f(u.cam, ...S.cam);
      gl.uniform3f(u.fw, ...f);
      gl.uniform3f(u.rt, ...r);
      gl.uniform3f(u.up, ...up);
      gl.uniform2f(u.lens, lx, ly);
      gl.uniform4f(u.La, ...LIGHT[from][0]);
      gl.uniform4f(u.Lb, ...LIGHT[when][0]);
      gl.uniform3f(u.Ma, ...LIGHT[from][1]);
      gl.uniform3f(u.Mb, ...LIGHT[when][1]);
      gl.uniform3f(u.boat, ...S.boat);
      gl.uniform3f(u.house, ...S.house, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function tick(now) {
      raf = 0;
      if (!run || dead) return;
      const dt = Math.min(100, now - last || 16);
      last = now;
      clock += Math.min(dt, 50) / 1000;
      draw(now);
      // a slow machine gets a coarser picture, then a still one: never a stuttering page
      if (shown && !opt.hold && ++frames > 20) {
        slow += dt > 34 ? 1 : -1;
        slow = Math.max(0, slow);
        if (slow > 24) {
          slow = 0;
          frames = 0;
          if (scale > 0.5) {
            scale *= 0.75;
            size();
          } else {
            opt.still = true;
            mixGo = null;
            mixAt = 1;
            from = when;
            draw(now);
            return;
          }
        }
      }
      raf = requestAnimationFrame(tick);
    }
    const wake = () => {
      if (run && !raf && !opt.still) {
        last = 0;
        raf = requestAnimationFrame(tick);
      }
    };
    const off = new AbortController();
    const heard = { signal: off.signal };
    addEventListener(
      'resize',
      () => {
        size();
        if (opt.still) draw(0);
      },
      heard
    );
    size();
    if (matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => (aim = [(e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2]), heard);
    document.addEventListener(
      'visibilitychange',
      () => {
        run = !document.hidden;
        wake();
      },
      heard
    );
    canvas.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      if (!dead) opt.fail?.();
      dead = true;
    });
    return {
      ok: true,
      enter() {
        if (opt.still) return;
        flyGo = performance.now();
        wake();
      },
      /** The page has gone: nothing is drawn or listened for, and the pictures leave the graphics card. */
      stop() {
        dead = true;
        off.abort();
        cancelAnimationFrame(raf);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      },
      info: () => ({ shape, when, shown, scale, still: !!opt.still, clock })
    };
  }
  root.LRFSignInFilm = film;
})(window);
