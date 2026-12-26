//use wheel.js
// Pictures: .lap 0 and 1, .ph 0 and 1. The stems are round 14's, the readings are examples.
const SZ={"size":[988,1672],"stem":{"6":[88,483.5],"7":[103,487],"8":[118,482.5],"9":[133,486.2],"10":[148,500.5],"11":[163,491],"12":[178,484.2],"13":[193,483],"14":[208,502.5],"15":[223,504],"16":[238,482.5]}},PIC=(k,n)=>`../../proposals/walk-slide/round-14/stems/${k}${String(n).padStart(2,'0')}.webp`;
document.body.innerHTML='<div class="a"></div><div class="b"></div><div class="c"></div><div class="d"></div>';
const D0=(s,o)=>wheel(document.querySelector(s),{still:1,...o});
D0('.a',{big:1,pl:2,mm:[13,11,0],x:14});D0('.b',{big:1,pl:2,mm:[13,11,14],x:13,done:1});D0('.c',{pl:0,x:12.8});D0('.d',{pl:2,mm:[13,11,14],x:13,done:1});
// a still keeps only what is in sight, so the tool measures what he sees
document.fonts.ready.then(()=>setTimeout(()=>document.querySelectorAll('.wh *').forEach(e=>{const s=getComputedStyle(e);if(s.visibility=='hidden'||+s.opacity<.01)e.remove()}),200));
