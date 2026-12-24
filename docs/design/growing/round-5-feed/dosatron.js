// The Dosatron, its tank, and the colors of what is in the tanks: the picture of ../round-3/feed.js, unchanged but for one slip: the 58% no longer stands on the line of the liquid. D14 is ../../water-and-steering/source/dosa/d14.svgpart.
const D14=`<defs>
<linearGradient id="d14b" x1="0" x2="1"><stop offset="0" stop-color="#123f78"></stop><stop offset=".22" stop-color="#2a6fc0"></stop><stop offset=".42" stop-color="#4a92dc"></stop><stop offset=".7" stop-color="#2464b0"></stop><stop offset="1" stop-color="#0f3566"></stop></linearGradient>
<linearGradient id="d14d" x1="0" x2="1"><stop offset="0" stop-color="#0e3361"></stop><stop offset=".4" stop-color="#235fa6"></stop><stop offset="1" stop-color="#0c2c55"></stop></linearGradient>
<linearGradient id="d14w" x1="0" x2="1"><stop offset="0" stop-color="#cfd8de"></stop><stop offset=".35" stop-color="#ffffff"></stop><stop offset=".7" stop-color="#eef2f5"></stop><stop offset="1" stop-color="#b3c0c9"></stop></linearGradient>
<linearGradient id="d14k" x1="0" x2="1"><stop offset="0" stop-color="#1b2229"></stop><stop offset=".45" stop-color="#4a535c"></stop><stop offset="1" stop-color="#161c22"></stop></linearGradient>
<linearGradient id="dtank" x1="0" x2="1"><stop offset="0" stop-color="#dfe5e1"></stop><stop offset=".3" stop-color="#ffffff"></stop><stop offset="1" stop-color="#cfd7d2"></stop></linearGradient>
</defs>
<path d="M0 67h74" stroke="#c9d2cc" stroke-width="7"></path>
<path d="M19 13C19 6 27 2 37 2S55 6 55 13V53H19z" fill="url(#d14b)"></path>
<path d="M23.5 12v36" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity=".35"></path>
<path d="M19.5 13.5C21 8 27 5 37 5" stroke="#ffffff" stroke-width="1.2" fill="none" stroke-linecap="round" opacity=".45"></path>
<rect x="24" y="25" width="26" height="7" rx="1.5" fill="#ffffff" opacity=".92"></rect><path d="M27 28.5h20" stroke="#1d5aa3" stroke-width="2" opacity=".85"></path>
<rect x="17" y="50" width="40" height="7" rx="2" fill="url(#d14d)"></rect><g stroke="#0a2547" stroke-width=".7" opacity=".6"><path d="M21 50.6v5.8M25 50.6v5.8M29 50.6v5.8M33 50.6v5.8M37 50.6v5.8M41 50.6v5.8M45 50.6v5.8M49 50.6v5.8M53 50.6v5.8"></path></g>
<path d="M16 57h42v16c0 2-1.5 3.5-3.5 3.5h-35C17.5 76.5 16 75 16 73z" fill="url(#d14b)"></path>
<path d="M4 61.5h9l1.5 1.5v8l-1.5 1.5H4l-1.5-1.5v-8z" fill="url(#d14d)"></path><path d="M61 61.5h9l1.5 1.5v8l-1.5 1.5h-9l-1.5-1.5v-8z" fill="url(#d14d)"></path>
<rect x="13" y="63" width="4" height="8" fill="#123f78"></rect><rect x="57" y="63" width="4" height="8" fill="#123f78"></rect>
<path d="M29 67h13" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" opacity=".9"></path><path d="M40 64l3.5 3-3.5 3" stroke="#ffffff" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity=".9"></path>
<rect x="23" y="76" width="28" height="6" rx="1.5" fill="url(#d14k)"></rect>
<rect x="25" y="82" width="24" height="11" rx="2" fill="url(#d14b)"></rect><g stroke="#0a2547" stroke-width=".7" opacity=".55"><path d="M28 83v9M31 83v9M34 83v9M37 83v9M40 83v9M43 83v9M46 83v9"></path></g>
<path d="M28 93h18v21c0 1.5-1 2.5-2.5 2.5h-13c-1.5 0-2.5-1-2.5-2.5z" fill="url(#d14w)" stroke="#9aa9b4" stroke-width=".7"></path>
<g stroke="#1d5aa3" stroke-width="1"><path d="M31 97h6M31 100.5h3.5M31 104h6M31 107.5h3.5M31 111h6"></path></g>
<rect x="30" y="116.5" width="14" height="5" rx="1.2" fill="url(#d14k)"></rect><path d="M33.5 121.5h7l-1.2 5h-4.6z" fill="#2b333b"></path>
<path d="M37 126.5c0 10 0 14 0 23.5" stroke="#cfe3ef" stroke-width="3.2" fill="none"></path><path d="M37 126.5c0 10 0 14 0 23.5" stroke="#7fa7bf" stroke-width="1" fill="none" opacity=".8"></path>
<path d="M8 148h58l-4 56H12z" fill="url(#dtank)" stroke="#a9b5ae" stroke-width="1"></path>
`;
const CA='#9db9d6',KK='#8fae6a',ONE='#7fb0a0',LOWC='#e59a78';
const d14=(lv,c,h,t)=>{const y=204-54*lv,x=v=>12-(204-v)*4/56;return`<svg viewBox="0 0 74 208" width="${h*74/208}" height="${h}" style="display:block;flex:none">${D14}<path d="M${x(y)+1} ${y}H${74-x(y)-1}L61.500 203H12.500Z" fill="${lv<.15?LOWC:c}"/><text x="37" y="${lv>.5&&lv<1?191:184}" text-anchor="middle" style="font:600 ${h>300?14:15}px IS;fill:#13241c">${t||Math.round(lv*100)+'%'}</text></svg>`};
const tank=(lv,c,w)=>{const y=50-46*lv,k=(50-y)*3.5/50;return`<svg viewBox="0 0 44 54" width="${w}" height="${w*54/44}" style="display:block;flex:none"><path d="M2 3H42L38 51H6Z" fill="#eef2ef" stroke="#a9b5ae" stroke-width="1.5"/><path d="M${6-k} ${y}H${38+k}L37.500 50H6.500Z" fill="${lv<.15?LOWC:c}"/></svg>`};
