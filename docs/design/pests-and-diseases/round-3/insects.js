// Seven animals, seen from above (the hornworm from the side), in one line weight and one green.
// Every drawing is made in its own units: the body is 100 long, so that a length in mm turns straight into a scale.
const IN=(()=>{
const G='#1f6b41',P='#dbead9',Q='#eef5ef',M='#94c5a0',W='#fff',n=v=>+v.toFixed(2);
// a limb: joints [x, y, half width]; each piece is a tapered capsule, drawn from the far end inwards
const limb=(J,f=Q)=>{let o='';for(let i=J.length-2;i>=0;i--){const[a,b,r0]=J[i],[c,d,s0]=J[i+1],r=n(r0*.8),s=n(s0*.78),L=Math.hypot(c-a,d-b)||1,u=(c-a)/L,v=(d-b)/L;
 o+=`<path d="M${n(a-v*r)} ${n(b+u*r)}L${n(c-v*s)} ${n(d+u*s)}A${s} ${s} 0 0 0 ${n(c+v*s)} ${n(d-u*s)}L${n(a+v*r)} ${n(b-u*r)}A${r} ${r} 0 0 0 ${n(a-v*r)} ${n(b+u*r)}Z" fill="${f}"/>`}return o};
// a feeler of beads: along a bent line, each bead with its own length and half width
const beads=(x,y,a,B,bend=0,f=Q)=>{let o='';for(const[l,w]of B){const c=x+Math.sin(a)*l/2,d=y-Math.cos(a)*l/2;o+=`<ellipse cx="${n(c)}" cy="${n(d)}" rx="${w}" ry="${n(l/2)}" transform="rotate(${n(a*180/Math.PI)} ${n(c)} ${n(d)})" fill="${f}"/>`;x+=Math.sin(a)*l;y-=Math.cos(a)*l;a+=bend}return o};
const both=h=>`<g>${h}</g><g transform="scale(-1 1)">${h}</g>`,p=(d,f='none',x='')=>`<path d="${d}" fill="${f}" ${x}/>`,hair=(x,y,a,l,k=.12)=>{const r=a*Math.PI/180,X=x+Math.sin(r)*l,Y=y-Math.cos(r)*l;return`<path d="M${n(x)} ${n(y)}Q${n((x+X)/2+Math.cos(r)*l*k)} ${n((y+Y)/2+Math.sin(r)*l*k)} ${n(X)} ${n(Y)}" fill="none"/>`};
const el=(x,y,a,b,f,r=0,s='')=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"${r?` transform="rotate(${r} ${x} ${y})"`:''} ${s}/>`,NO='stroke="none"';
// shading as an engraver does it: dots, close together at the edge and thinning inwards. Left out of small drawings.
const stip=(cx,cy,a,b,N,o={})=>{let q=o.seed||7,h='';const R=()=>(q=(q*16807)%2147483647)/2147483647;for(let i=0;i<N;i++){const t=(o.from??-.6)+R()*(o.span??2.9),k=1-Math.pow(R(),2)*(o.deep||.42)-.05;h+=el(n(cx+Math.cos(t)*a*k),n(cy+Math.sin(t)*b*k),.42,.42,G,0,NO)}return`<g class="stip">${h}</g>`};
const D={};
// Western flower thrips. Eight-jointed feelers, long hairs on the corners of the neck, strap wings with a fringe, laid back.
D.thrips={box:[-46,-30,92,140],h:()=>{
 const legs=both(limb([[8,21,2.6],[21,12,2.7],[28,0,1.6],[29.500,-5,1.3]])+limb([[11,37,2.6],[27,38,2.6],[37,48,1.6],[41,52,1.3]])+limb([[10,47,3],[27,58,2.9],[36,75,1.6],[38.500,80,1.3]]));
 let seg='';const w=y=>y<62?12.5+(y-50)*.08:13.5-Math.pow((y-62)/38,1.7)*12.2;for(let i=1;i<9;i++){const y=50+i*5.2;seg+=`<path d="M${n(-w(y))} ${n(y)}Q0 ${n(y+1.6)} ${n(w(y))} ${n(y)}" fill="none"/>`}
 const abd=p('M-12.500 49C-15 62 -14 76 -8 88C-5.500 93 -2.500 98 0 100C2.500 98 5.500 93 8 88C14 76 15 62 12.500 49Z',P)+seg+both(hair(4,95,165,9)+hair(6.500,91,155,8)+hair(9.500,85,140,6));
 // one wing, folded back and a little out; the fringe on its outer edge is the longer one
 let fr='';for(let i=0;i<17;i++){const t=i/16,x=11.5+t*9.5+Math.sin(t*3.1)*2.4,y=36+t*51;fr+=`<path d="M${n(x)} ${n(y)}L${n(x+5.5+Math.sin(t*3)*3)} ${n(y+9.5)}" fill="none"/>`}
 const wing=both(fr+p('M7 34C12 35 15.500 48 18.800 64C21 75 22.300 84 21 88.500C18.500 90 15 82 12 70C9 58 6.500 44 7 34Z',W,'fill-opacity=".82"')+p('M9 37C12.500 52 16 70 20 86'));
 const th=p('M-10 25C-14.500 28 -15.500 38 -13 50L13 50C15.500 38 14.500 28 10 25Z',P)+p('M-9 37Q0 41 9 37M-5 27.500Q0 30.500 5 27.500');
 const pro=p('M-8.500 12.500C-12 14 -12 23 -10 26Q0 28.500 10 26C12 23 12 14 8.500 12.500Q0 11 -8.500 12.500Z',Q)+both(hair(9.500,25,140,8.5)+hair(7,26,160,7.5)+hair(9,13.500,40,6));
 const ant=both(beads(3.4,1.2,.24,[[3,2],[3.8,1.9],[5.4,1.9],[5,2],[3.9,1.7],[6,1.8],[2,.9],[2.4,.7]],.05));
 const head=p('M-7.500 13.500L-7.800 3C-7 .4 7 .4 7.800 3L7.500 13.500Z',Q)+both(el(6.300,4.800,2.500,3.500,G)+hair(3,6,28,5))+el(0,5,.9,.9,G)+both(el(2.100,7.800,.9,.9,G));
 return legs+abd+stip(0,68,13,30,70)+th+stip(0,38,14,13,34,{seed:5})+wing+pro+ant+head}};
// Two-spotted spider mite, the female: eight legs, long hairs on the back, a dark spot on each side.
D.mite={box:[-86,-44,172,192],h:()=>{
 const L=(a,b,c,d,e)=>limb([[...a,4.6],[...b,4.4],[...c,3.6],[...d,2.8],[...e,1.8]]);
 const legs=both(L([15,16],[28,0],[38,-16],[43,-28],[44,-38])+L([24,24],[43,13],[58,4],[68,-3],[75,-11])+L([31,60],[50,65],[64,76],[72,87],[77,98])+L([27,70],[41,83],[51,101],[56,116],[58,130]))+both(hair(37,-14,60,9)+hair(57,4,20,9)+hair(64,76,60,9)+hair(50,100,80,9));
 const mouth=p('M-6 6L-4 -9Q0 -13 4 -9L6 6Z',Q)+both(limb([[7,4,3],[9.500,-6,2.400],[7,-11,1.500]]));
 const body=p('M0 2C17 2 25 11 29 25C35 43 35 62 29 78C23 93 11 100 0 100C-11 100 -23 93 -29 78C-35 62 -35 43 -29 25C-25 11 -17 2 0 2Z',P);
 const spots=both(p('M17 33C24 32 28 40 28 49C28 57 25 64 20 65C16 66 17 59 14 55C10 50 11 43 13 40C14 36 14 33 17 33Z',G))+both(el(17,19,2.200,2.200,G));
 const hs=both([[7,10,14,13],[15,14,38,14],[23,25,62,15],[8,28,20,16],[26,44,80,15],[8,46,170,17],[27,62,100,15],[8,66,170,17],[21,80,130,15],[7,84,172,16],[11,95,158,11]].map(q=>hair(...q)).join(''));
 return legs+mouth+body+p('M-24 29Q0 35 24 29')+stip(0,51,32,49,230)+spots+hs}};
// Green peach aphid without wings: a pear, feelers as long as the body, two tubes at the back and a small tail.
D.aphid={box:[-62,-34,124,158],h:()=>{
 const legs=both(limb([[14,24,3.200],[31,10,2.900],[41,-10,1.900],[43,-17,1.500]])+limb([[20,40,3.200],[42,37,2.900],[55,55,1.900],[58,62,1.500]])+limb([[21,54,3.400],[40,72,3.200],[50,103,1.900],[52,111,1.500]]));
 const tubes=both(limb([[17,80,2.700],[21,89,2.500],[25,98,3.300],[28.500,107,2]],P)+el(28.700,107.500,2.700,1.200,Q,-22));
 const body=p('M0 1C8 1 12 5 13.500 11C20 20 26 34 28 50C30 68 25 84 14 92C9 96 5 97 0 97C-5 97 -9 96 -14 92C-25 84 -30 68 -28 50C-26 34 -20 20 -13.500 11C-12 5 -8 1 0 1Z',P);
 const tail=p('M-4.500 95C-4 101 -2 106 0 107C2 106 4 101 4.500 95Z',Q)+both(hair(3.500,100,130,5)+hair(3,104,145,5));
 const lines=p('M-14 13Q0 17 14 13M-20.500 24Q0 30 20.500 24M-24.500 35Q0 42 24.500 35')+p('M-19 47Q0 53 19 47M-20 57Q0 63 20 57M-20 67Q0 73 20 67M-18 77Q0 82 18 77M-11 88Q0 91 11 88','none');
 const head=both(p('M3 3C4 -1 8 -2.500 10 1L10 6L4 5Z',Q)+limb([[8.500,0,2.300],[12,-6,1.700],[24,-17,1.300],[40,-12,1.200],[50,4,1.100],[54,18,1],[55,38,.7]],Q)+el(12.600,8,2.400,3.200,G));
 return legs+tubes+tail+body+stip(0,54,28.500,43,250)+lines+head}};
// Greenhouse whitefly at rest: four white wings laid flat, broad behind, over a small pale body.
D.whitefly={box:[-56,-26,112,134],h:()=>{
 const legs=both(limb([[8,20,1.900],[22,11,1.900],[29,-2,1.300],[31,-8,1]])+limb([[10,28,1.900],[29,25,1.900],[42,29,1.300],[47,34,1]])+limb([[9,34,1.900],[27,42,1.900],[43,66,1.300],[47,72,1]]));
 const ab=p('M-9 32C-11 50 -8 68 0 74C8 68 11 50 9 32Z',P);
 const wing=(k)=>`<g transform="scale(${k} 1)">${p('M3 24C15 20 26 33 33 51C39 67 40 85 31 95C22 103 7 97 1.500 84C-2.500 72 -2 42 3 24Z',W,k>0?'fill-opacity=".9"':'')}${p('M5 27C12 44 17 66 22 90M9 41C15 44 21 47 27 49')}</g>`;
 const th=p('M-9 13C-12 19 -11.500 30 -8 34Q0 38 8 34C11.500 30 12 19 9 13Q0 9.500 -9 13Z',P)+p('M-7 22Q0 26 7 22');
 const head=p('M-8.500 11C-9.500 4 -5 0 0 0C5 0 9.500 4 8.500 11Q0 14.500 -8.500 11Z',Q)+both(el(6.700,5,2.300,3,G)+el(6.900,9.300,1.900,1.700,G))+both(beads(3.200,1.500,.42,[[2.400,1.300],[3.800,1.500],[6.500,1],[3.200,.9],[3.600,.9],[3.200,.9],[4,.8]],.05));
 return legs+ab+wing(1)+wing(-1)+th+stip(0,23,10.5,12,26)+head}};
// Striped cucumber beetle: three dark stripes the whole length of the wing covers, dark head, plain neck.
D.cuke={box:[-62,-46,124,152],h:()=>{
 const legs=both(limb([[12,22,3.400],[29,14,3.600],[41,2,2.200],[44,-3,2],[47,-8,1.700]])+limb([[15,38,3.400],[36,39,3.700],[48,54,2.200],[51,59,2],[53,65,1.700]])+limb([[15,50,3.600],[36,63,4],[46,84,2.300],[48,90,2],[51,96,1.700]]));
 const ant=both(beads(4.500,2,.5,[[5,1.900],[3,1.500],[4.500,1.400],[6.500,1.500],[6,1.500],[6,1.500],[6,1.500],[6,1.500],[6,1.500],[6,1.400],[7,1.300]],.075,M));
 const head=p('M-10.500 13C-12 5 -7 0 0 0C7 0 12 5 10.500 13Z',G)+both(el(9.300,7.500,2.400,3.200,W));
 const neck=p('M-15 12.500Q0 9.500 15 12.500C18 18 17.500 25 16 29.500Q0 32.500 -16 29.500C-17.500 25 -18 18 -15 12.500Z',Q)+both(el(6.500,21.500,2.600,1.800,P,-20));
 const el_=p('M-18 30C-24 34 -26 48 -26.500 62C-27 80 -20 96 -8 100Q0 101.500 8 100C20 96 27 80 26.500 62C26 48 24 34 18 30Q0 27.500 -18 30Z',Q);
 const st=p('M-3.600 32L3.600 32C4.600 52 4.600 78 2 99.500L-2 99.500C-4.600 78 -4.600 52 -3.600 32Z',G)+both(p('M11.500 31C17 33 18.500 48 19 62C19.300 78 14.500 91 8.500 98C10.800 86 11.800 74 11.500 62C11.300 50 10 40 11.500 31Z',G))+both([0,1].map(k=>[...Array(8)].map((_,i)=>el(n((k?22.600:7.600)-(k&&i>5?1.500*(i-5):0)),40+i*7,.55,.55,G,0,NO)).join('')).join(''))+p('M0 32V99','none','stroke="#fff"');
 const scut=p('M-3 29L3 29L0 35Z',G);
 return legs+ant+head+neck+stip(0,21,16.5,9,40)+el_+stip(0,64,26,36,130,{deep:.25})+st+scut}};
// Crucifer flea beetle: small, dark and shining, with the thick back legs that throw it.
D.flea={box:[-60,-40,120,146],h:()=>{
 const legs=both(limb([[15,24,3.600],[31,15,3.800],[42,3,2.400],[47,-5,1.900]])+limb([[20,42,3.600],[39,42,3.900],[49,55,2.400],[53,63,1.900]])+limb([[20,56,6],[41,66,8.200],[40,69,3.600],[35,90,2.500],[41,98,1.900]]));
 const ant=both(beads(4,2,.5,[[5,2.100],[4,1.700],[4,1.700],[5,1.900],[5,2],[5,2.100],[5,2.200],[5,2.200],[5,2.200],[5,2.200],[6,2]],.07,M));
 const head=p('M-11 13C-12 5 -7 0 0 0C7 0 12 5 11 13Z',M)+both(el(9.800,7,2.300,3.200,W))+p('M-4 5L0 9L4 5');
 const neck=p('M-19 13Q0 8.500 19 13C22.500 19 22.500 26 21.500 31Q0 35 -21.500 31C-22.500 26 -22.500 19 -19 13Z',M)+both([...Array(9)].map((_,i)=>el(3+(i%5)*3.700,16.500+Math.floor(i/5)*6+(i%2)*2,.6,.6,G,0,NO)).join(''));
 const cov=p('M-23 32C-29 40 -30 54 -29 66C-27 84 -16 98 0 100C16 98 27 84 29 66C30 54 29 40 23 32Q0 28 -23 32Z',M);
 const rows=both([5,10,15,20,24.500].map((x,k)=>[...Array(k>3?7:k>2?9:11)].map((_,i)=>{const y=39+i*5+(k>2?3:0),q=x*(1-Math.pow(Math.max(0,(y-58)/52),2.200));return el(n(q),y,.6,.6,G,0,NO)}).join('')).join(''));
 const shine=p('M14 41C20 43 23 53 22.500 64C22.300 69 20 69 19.300 64C18.500 55 15 49 12.500 45C11.500 42.500 12 40.500 14 41Z',W,NO);
 return legs+ant+head+neck+cov+stip(0,65,28.500,35,170,{deep:.3})+rows+p('M0 31V100')+shine}};
// Tobacco hornworm, side on, head to the left. 100 long, about 14 high.
D.hornworm={box:[-3,-9,108,25],h:()=>{
 const S=[...Array(12)].map((_,i)=>7+i*7.35);// the front edge of each ring: three of the chest, then the belly's
 const top=x=>.6+4.600*Math.pow(Math.max(0,1-x/24),1.400)+2.600*Math.pow(Math.max(0,(x-84)/16),2),bot=x=>13-1.600*Math.pow(Math.max(0,1-x/16),1.500)-3.200*Math.pow(Math.max(0,(x-90)/10),2);
 let d=`M7 ${n(top(7))}`;S.slice(1).concat([95.200]).forEach((x,i)=>{const a=S[i];d+=`Q${n((a+x)/2)} ${n(top((a+x)/2)-.900)} ${n(x)} ${n(top(x))}`});d+='C99 3.500 100.500 6 99.500 9.500C98.500 11.500 96.500 11.800 95.200 11.900';
 const E=S.concat([95.200]);for(let i=E.length-1;i>0;i--)d+=`Q${n((E[i]+E[i-1])/2)} ${n(bot((E[i]+E[i-1])/2)+.500)} ${n(E[i-1])} ${n(bot(E[i-1]))}`;
 const body=p(d+'Z',P),rings=S.slice(1).map(x=>p(`M${n(x)} ${n(top(x))}Q${n(x+1)} 7 ${n(x)} ${n(bot(x))}`)).join('');
 const pro=(x,f=P)=>p(`M${x-2.700} 12C-0 0 0 0 0 0`.replace('C-0 0 0 0 0 0',`L${x-2.200} 14.800Q${x} 15.900 ${x+2.200} 14.800L${x+2.700} 12Z`),f)+p(`M${x-1.900} 14.900L${x+1.900} 14.900`);
 const legs=[S[0]+3,S[1]+2.600,S[2]+2.600].map((x,i)=>p(`M${n(x-1.300)} ${n(bot(x)-.500)}L${n(x-1.700)} ${n(bot(x)+2)}L${n(x-2.500)} ${n(bot(x)+3.600)}L${n(x-.6)} ${n(bot(x)+2.300)}L${n(x+1.300)} ${n(bot(x)-.500)}Z`,Q)).join('');
 const prolegs=[5,6,7,8].map(i=>pro(n(S[i]+3.700))).join('')+p('M93.500 11C93.500 14 94.500 15.200 97 15.200C99.500 15 100.500 13 100 9Z',P)+p('M94.700 14.900L98.600 14.900');
 // seven slanting stripes, each from low on one ring to the back of the next
 const st=[3,4,5,6,7,8,9].map(i=>{const x=S[i]+.9,y=9.800;return p(`M${n(x)} ${y}C${n(x+3)} 8.300 ${n(x+6.500)} 5 ${n(x+8.600)} 1.700L${n(x+9.700)} 1.900C${n(x+7.600)} 5.900 ${n(x+4)} 9.200 ${n(x+.4)} 10.600Z`,W)}).join('');
 const sp=[0,3,4,5,6,7,8,9,10].map(i=>el(n(S[i]+3.400),i?7.900:7.400,.55,.95,G)).join('');
 const horn=p('M86.500 .9C88.500 -2 91.500 -5.200 96 -6.200C94.500 -3.500 92.500 -.8 91 1.400Z',G);
 const head=p('M7.800 3.900C4.600 2.800 1.500 4.300 .8 7.200C.2 9.900 1.600 12.500 4.200 12.600L8 12.300Q9.200 8 7.800 3.900Z',Q)+p('M4.200 3.700C5.200 6 4.600 9 3.300 10.600')+[[2,9.500],[2.500,8.300],[2.200,10.700]].map(q=>el(q[0],q[1],.35,.35,G)).join('');
 return prolegs+legs+horn+body+rings+st+sp+head}};
// draw(name, px for the 100 long body, stroke)
const parts={};
const draw=(k,s,o={})=>{const[x,y,w,h]=D[k].box,q=s/100;return`<svg class="bug" viewBox="${x} ${y} ${w} ${h}" style="width:${n(w*q)}px;height:${n(h*q)}px;display:block;overflow:visible;flex:none;${o.st||''}"><g class="${s<150?'few':''}" stroke="${G}" stroke-width="${n((o.w||1.4)/q)}" stroke-linecap="round" stroke-linejoin="round">${parts[k]=parts[k]||D[k].h()}</g></svg>`};
// the same animal as the eye sees it at its own size: the outline filled, no detail finer than the screen can hold
const SIL={thrips:'M0 0C5 0 8 4 9 12C12 20 14 34 13 50C14 66 10 86 0 100C-10 86 -14 66 -13 50C-14 34 -12 20 -9 12C-8 4 -5 0 0 0Z',mite:'M0 2C22 2 33 25 33 52C33 80 20 100 0 100C-20 100 -33 80 -33 52C-33 25 -22 2 0 2Z',aphid:'M0 1C10 1 27 30 28 50C30 80 16 97 0 97C-16 97 -30 80 -28 50C-27 30 -10 1 0 1Z'};
return{draw,D,SIL,n}})();
