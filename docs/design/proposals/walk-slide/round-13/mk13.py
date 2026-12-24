"""Round 13 of the walk: makes src.html from round 12's, one change at a time. python3 mk13.py"""
import os
H=os.path.dirname(os.path.abspath(__file__)); s=open(H+'/../round-12/src.html').read()
def r(a,b,n=1):
    global s
    assert a in s,a[:100]; s=s.replace(a,b) if n==0 else s.replace(a,b,n)
r('<title>Walk, round 12</title>','<title>Walk, round 13</title>')
# ---- pages
r("['stem','Stem','A'],","['stem','Stem','A'],['size','Stem by eye','A'],['spot','Where to measure','A'],['card','Card','A'],['coin','Quarter','A'],['wrench','Wrenches','A'],")
r("['cherry','Cherry','A'],","['cherry','Cherry','A'],['wire','The wire','A'],['lower','Lower: how','A'],")
r("['done','What got done','A'],","['done','What got done','A'],['rows','What was lowered','A'],")
r("['pepper','Peppers','B'],","['pepper','Peppers','B'],['wireB','The wire','B'],['lowerB','Lower: how','B'],")
r("['figs','Figures','A']]","['figs','Figures','A'],['out','Outside','O']]")
r("own:[],say:'',over:{}}","own:[],say:'',over:{},wire:null,wireB:null,low:{rows:null,ft:1},pl:0,no:{},stop:null,out:[],small:0}")
r("A:['full','signs','stem','cherry',","A:['full','signs','stem','cherry','wire',"); r("B:['cuke','pepper',","B:['cuke','pepper','wireB',")
r("SUB={pest:'fresh',","SUB={size:'stem',spot:'size',card:'stem',coin:'card',wrench:'stem',lower:'wire',lowerB:'wireB',rows:'done',out:'home',pest:'fresh',")
r("if(n==='pest')return to('names');","if(n==='out'){S.over.O=1;return to('home','bwd')}if(n==='lower'||n==='lowerB')return to(BACK||SUB[n],'bwd');if(n==='rows')return to('done','bwd');if(n==='spot')return to('size','bwd');if(n==='pest')return to('names');")
r("['Plants','Water','Problems','Jobs','The move'][st]}</i>","['Plants','Water','Problems','Jobs','The move'][st]}</i>")
r("const H=()=>PAGES[at][2]","let BACK=null;const H=()=>PAGES[at][2]")
# closing in the middle keeps the place
r("$$('[data-x]').forEach(b=>b.onclick=()=>to(0,'bwd'))","$$('[data-x]').forEach(b=>b.onclick=()=>{const n=PAGES[at][0],h=H();if(h!=='O'&&LINE[h].includes(n)&&!n.startsWith('end'))S.stop={h,n};to(0,'bwd')})")
r("function to(n,w='fwd'){","function to(n,w='fwd'){if(typeof n==='string'&&n.startsWith('end'))S.stop=null;")
# ---- the stem: a third way in, by eye
r("left:`<button class=\"mic\" aria-label=\"Talk\">${MIC}</button>`,photo:`${BG()}<canvas></canvas><div class=\"slots ab\"","left:`<button class=\"mic\" aria-label=\"Talk\">${MIC}</button><button class=\"k w\" data-eye>By eye</button>`,wire(){$('[data-eye]').onclick=()=>{hush();S.pl=Math.max(0,S.mm.findIndex(v=>!v));to(MMPX()?'size':'card')}},photo:`${BG()}<canvas></canvas><div class=\"slots ab\"")
# ---- the move can be refused as easily as taken
r("$('[data-ow]').onclick=()=>to(b?'waysB':'ways')}","$('[data-ow]').onclick=()=>to(b?'waysB':'ways');const nt=document.createElement('button');nt.className='k w nt';nt.textContent='Not this week';$('.ft').prepend(nt);nt.onclick=()=>{S.no[b?'B':'A']=1;next()};$('[data-n]').addEventListener('click',()=>{S.no[b?'B':'A']=0},true);$('.ft').classList.add('two')}")
r("return[['look',w[4],'This week’s move'],","return[...(S.no.A?[]:[['look',w[4],'This week’s move']]),...(S.wire===2?[['houseA','Lower the tomatoes','At the wire. 8 rows']]:[]),")
r("['The move',w[1]]]:[['Cucumbers'","['The move',S.no.A?'None':w[1]]]:[['Cucumbers'"); r("['Peppers',W(S.look.pepper)],['The move',w[1]]]","['Peppers',W(S.look.pepper)],['The move',S.no.B?'None':w[1]]]")
# ---- what got done: one press records the lowering, Change opens what it recorded
r("['Lower the plants','Full size and cherry','houseA']","['Lower the tomatoes','8 rows, 1 ft of twine each','houseA']")
r("const show=plain({stage:3,q:'What got done last week?'","const show=plain({stage:3,q:'Still open from last week'")
r("window.say=heard;draw3();","window.say=heard;draw3();")
r("n===3?'Nothing comes back.':'The rest come back this week.'","n===3?'Nothing comes back.':'Two more were ticked on Today.'")
r("function worked(){","""/* ---------- lean and lower ---------- */
const lowText=()=>`${S.low.rows?S.low.rows.length:8} row${S.low.rows&&S.low.rows.length===1?'':'s'}, ${['6 in.','1 ft','18 in.','2 ft'][S.low.ft]}`;
const SPR={};
/** One vine's leaves, tip to lowest leaf, put together once from the plant strip: the tip whole, then its lower part again and again. */
function vine(k,w,n,ph=0){const id=k+w+n+'_'+ph;if(SPR[id])return SPR[id];const im=pic[k];if(!im.complete||!im.naturalWidth)return null;const f=im.naturalHeight,fr=[6,7,5][ph],step=w*[.40,.43,.37][ph],c=document.createElement('canvas');c.width=w;c.height=w+step*(n-1);const g=c.getContext('2d');
  for(let j=n-1;j>=0;j--){const t=document.createElement('canvas');t.width=t.height=w;const q=t.getContext('2d');q.imageSmoothingQuality='high';if((j+(ph===1))%2){q.translate(w,0);q.scale(-1,1)}q.drawImage(im,fr*f,0,f,f,0,0,w,w);q.setTransform(1,0,0,1,0,0);q.globalCompositeOperation='destination-in';const a=q.createLinearGradient(0,0,0,w);if(j){a.addColorStop(.30,'#0000');a.addColorStop(.48,'#000')}else a.addColorStop(0,'#000');a.addColorStop(.80,'#000');a.addColorStop(1,'#0000');q.fillStyle=a;q.fillRect(0,0,w,w);g.drawImage(t,0,j*step)}
  return SPR[id]=c}
/** The same leaves, cut to a length, thinning out at the bottom. */
function cut(k,w,v,h){const id='c'+k+w+'_'+v+'_'+h;if(SPR[id])return SPR[id];const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(vine(k,w,7,v),0,0);g.globalCompositeOperation='destination-in';const a=g.createLinearGradient(0,h-w*.30,0,h);a.addColorStop(0,'#000');a.addColorStop(1,'#0000');g.fillStyle=a;g.fillRect(0,0,w,h);return SPR[id]=c}
const mix=(a,b,t)=>a+(b-a)*t,cl=t=>clamp(t,0,1),ease=t=>t*t*(3-2*t);
/** A bed from the side. o: room (inches from head to wire), strip, down (inches), over (plants), crop. Heights are a picture, not his house. */
function bedArt(c,o){if(!c)return null;const W=c.clientWidth,ph=c.closest('.ph'),d=DPR();if(!W)return null;const H=(ph.H||ph.clientHeight),G=H-76-44,wy=104,s=(G-wy)/84,sp=17*s*1.18,cu=o.crop==='cuke';c.width=W*d;c.height=H*d;c.style.height=H+'px';const g=c.getContext('2d');g.scale(d,d);g.lineCap='round';g.lineJoin='round';
  const w=Math.round(25*s*d),LVS=[0,1,2].map(v=>vine(cu?'cuke':'look',w,7,v)),LV=LVS[0],LQ=vine(cu?'cuke':'look',w,2);if(!LV){pic[cu?'cuke':'look'].addEventListener('load',()=>c.isConnected&&bedArt(c,o),{once:true});return null}
  /* the bed, or the bags */
  if(cu){for(let i=-1;i<7;i++){const x=W*.5+(i-2.5)*sp-8;const a=g.createLinearGradient(x-sp*.42,0,x+sp*.42,0);a.addColorStop(0,'#23282a');a.addColorStop(.35,'#444b4d');a.addColorStop(1,'#1b1f20');g.fillStyle=a;g.beginPath();g.roundRect(x-sp*.40,G-2,sp*.80,36,9);g.fill()}}
  else{const a=g.createLinearGradient(0,G-6,0,G+34);a.addColorStop(0,'#6b4a33');a.addColorStop(1,'#4a3223');g.fillStyle=a;g.beginPath();g.roundRect(-20,G-2,W+40,34,8);g.fill()}
  const row=(dir,al,yo,fx,only)=>{g.save();g.globalAlpha=al;const X=i=>fx+dir*(i+o.over)*sp,yy=wy+yo,gy=G+yo*.35-3;
    g.strokeStyle='#3d4b45';g.lineWidth=3;g.beginPath();g.moveTo(-5,yy);g.lineTo(W+5,yy);g.stroke();
    for(let i=-7;i<=7;i++){if(only!=null&&(only?i!==0:i===0))continue;const x=X(i),hd=yy+7*s+(o.room+o.down)*s;const rx=fx+dir*(i-3.4)*sp,lane=gy-4-((i+70)%4)*4.6;if(Math.max(x,rx)<-60||Math.min(x,rx)>W+60)continue;const len=((cu?44:52)-o.room*.95)*s;
      /* stem: root, along the bed, up to the head */
      const st=(col,lw,off)=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();g.moveTo(rx,gy+3+off);g.quadraticCurveTo(rx+dir*8,lane+off,rx+dir*26,lane+off);g.lineTo(x-dir*34,lane+off);g.bezierCurveTo(x-dir*8,lane+off,x-off,lane-16,x-off,lane-52);g.lineTo(x-off,hd+4);g.stroke()};
      if(only)st('#ffffffcc',9.5,0);st('#5d7f3d',only?6.4:5.2,0);st('#a9c67c',only?2.2:1.6,1.1);
      /* twine and its hook */
      g.strokeStyle='#fdfdf8';g.lineWidth=1.7;g.beginPath();g.moveTo(x,yy+10);g.lineTo(x,hd+20);g.stroke();
      if(o.strip<1){g.globalAlpha=al*(1-o.strip);g.drawImage(LQ,0,LQ.height*.36,w,LQ.height*.64,x-w/d/2,hd+len-6*s,w/d,LQ.height*.64/d*.72);g.globalAlpha=al}
      {const hh=Math.round(len+w/d*.15+14);g.drawImage(cut(cu?'cuke':'look',w,(i+9)%3,Math.round(hh*d/8)*8),x-w/d/2,hd-w/d*.15,w/d,hh)}
      if(cu)[[24,1,.55],[31,-1,.85],[38,1,1],[43,-1,1]].forEach(([q,sd,z])=>{if(q*s>len)return;const cx=x+sd*7,cy=hd+q*s,L=13*s*z,a=g.createLinearGradient(cx-5,0,cx+5,0);a.addColorStop(0,'#2f5a2a');a.addColorStop(.4,'#5b8a45');a.addColorStop(1,'#234a22');g.fillStyle=a;g.beginPath();g.roundRect(cx-4.4*z,cy,8.8*z,L,4.4*z);g.fill()});
      else[[19,1,'#9fbf74','#6d9148'],[27,-1,'#a9c47c','#76994e'],[35,1,'#e6b35e','#c07a2c'],[43,-1,'#e58254','#bd4a25'],[51,1,'#dd5a3d','#a62c1b']].forEach(([q,sd,a1,a2])=>{if(q*s>len)return;for(const[u,v]of[[0,0],[7.5,3],[2.5,8.5],[9.5,11]]){const R=5.3*s/4.2,cx=x+sd*(5+u*s/4.2),cy=hd+(q+v/4.2)*s,a=g.createRadialGradient(cx-R*.35,cy-R*.4,.5,cx,cy,R*1.05);a.addColorStop(0,'#fff6e0');a.addColorStop(.22,a1);a.addColorStop(1,a2);g.fillStyle=a;g.beginPath();g.arc(cx,cy,R,0,7);g.fill()}});
      g.strokeStyle='#22302a';g.lineWidth=2.4;g.beginPath();g.arc(x,yy-1,5,Math.PI*.95,Math.PI*2.05);g.moveTo(x+5,yy);g.lineTo(x+2,yy+6);g.stroke();g.fillStyle='#fff';g.strokeStyle='#22302a';g.lineWidth=1.6;g.beginPath();g.roundRect(x-5,yy+5,10,12,3);g.fill();g.stroke();g.strokeStyle='#9aa89f';g.lineWidth=1;g.beginPath();for(const k of[8.5,11,13.5]){g.moveTo(x-3.4,yy+k);g.lineTo(x+3.4,yy+k)}g.stroke()}
    g.restore()};
  if(!cu)row(-1,.22,-12,W*.5+sp*.5);const F=W*.5-sp*.55;row(1,.5,0,F,false);row(1,1,0,F,true);
  return{W,H,G,wy,s,sp,F,hd:wy+7*s+(o.room+o.down)*s,x:F+o.over*sp}}
const PILL=(x,y,t,a='middle')=>{const w=t.length*8.2+26,l=a==='middle'?x-w/2:a==='end'?x-w:x;return`<rect x="${l}" y="${y-18}" width="${w}" height="36" rx="18" fill="#fff" style="filter:drop-shadow(0 2px 4px #14291f40)"/><text x="${l+w/2}" y="${y+6}" text-anchor="middle" font-size="17" font-weight="600" fill="#14291f">${t}</text>`};
const ARR=(x1,y1,x2,y2)=>{const a=Math.atan2(y2-y1,x2-x1),h=k=>`${x2-15*Math.cos(a+k)} ${y2-15*Math.sin(a+k)}`,p=`M${x1} ${y1}L${x2} ${y2}M${h(.6)}L${x2} ${y2}L${h(-.6)}`;return`<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${p}" stroke="#fff" stroke-width="10"/><path d="${p}" stroke="#c8400c" stroke-width="5"/></g>`};
/** How near the wire: the reading. The heads rise as the pill goes along. */
function wire(h){const A=h==='A',K=A?'wire':'wireB';page({tint:TINT.heat,stage:0,q:A?'Tomato heads and the wire':'Cucumber heads and the wire',g:'linear-gradient(90deg,#c5e3b0 8%,#f6e5ac 52%,#f2bb9c 94%)',photo:BG()+'<canvas class="bed"></canvas>',words:['Room left','Close','At the wire'],say:['Asked again next Monday.','They will need it next week.','Lower them this week. It joins the jobs.'],val:S[K],ask:['How near?',A?'Look along bed 2.':'Look along bed 1.'],put:v=>S[K]=v,step:130,rest:0,left:'<button class="k w" data-how>Show how</button>',wire(){$('[data-how]').onclick=()=>{BACK=K;to(A?'lower':'lowerB')}},paint:(u,none)=>bedArt($('canvas.bed'),{room:none?9:mix(20,0,u/2),strip:0,down:0,over:0,crop:A?'tom':'cuke'})})}
/** The work itself, in order. Slide through it, or press a word. */
function lower(h){const A=h==='A';page({tint:['#e4ebe2','#e4ebe2','#e4ebe2','#e4ebe2'],stage:0,q:A?'Lean and lower, House A':'Lean and lower, cucumbers',g:'linear-gradient(90deg,#e6ecdf,#d3e8c1)',photo:BG()+'<canvas class="bed"></canvas><svg class="ov"></svg>',words:['Now','Leaves off','Let down','Over'],say:A?['The heads have reached the wire.','Keep one leaf below the lowest cluster.','About 1 ft of twine off each hook.','Each hook one plant along, same way.']:['The heads have reached the wire.','Up to just below the next fruit.','Let the string out, tip under the wire.','Slide each hook along the wire.'],val:null,def:0,rest:0,defKey:'Got it',key:()=>'Got it',put:()=>{},step:100,
  paint:u=>{const a=bedArt($('canvas.bed'),{room:0,strip:ease(cl(u)),down:12*ease(cl(u-1)),over:ease(cl(u-2)),crop:A?'tom':'cuke'}),v=$('.ov');if(!a||!v)return;v.setAttribute('viewBox',`0 0 ${a.W} ${a.H}`);v.style.height=a.H+'px';const k=Math.round(u),near=Math.abs(u-k)<.12,right=a.x+46;v.innerHTML=!near?'':k===0?PILL(a.W/2,a.wy+34,'No room'):k===1?PILL(a.W/2,a.hd+61*a.s,'Bare to here'):k===2?ARR(a.x-34,a.wy+8,a.x-34,a.hd+2)+PILL(a.x-48,a.wy+34,A?'1 ft':'Down','end'):ARR(a.F,a.wy-17,a.x-3,a.wy-17)+PILL(a.x+14,a.wy-17+0,'1 plant','start')}})}
/** What was lowered: his beds, two rows each. All of them unless he says otherwise. */
function rows(){const all=[];[4,3,2,1].forEach(b=>['W','E'].forEach(k=>all.push(b+k)));const on=()=>S.low.rows||all;const FT=['6 in.','1 ft','18 in.','2 ft'];
  page({tint:['#cfe3c4','#cfe3c4','#cfe3c4','#cfe3c4'],stage:3,q:'How much twine, each plant',g:'linear-gradient(90deg,#e6ecdf,#cfe3c4)',photo:`<div class="top rw"><div class="hq2">${[4,3,2,1].map(b=>`<b>Bed ${b}</b>${['W','E'].map(k=>`<button data-r="${b+k}">${k==='W'?'West':'East'}<i>${TK}</i></button>`).join('')}`).join('')}</div></div>`,words:FT,say:FT.map(()=>''),val:S.low.ft,put:v=>S.low.ft=v,step:100,head:()=>[lowText(),on().length===8?'Press a row you did not lower.':'Press a row to put it back.'],key:()=>'Save',paint:()=>{},wire(){const re=()=>$$('[data-r]').forEach(e=>e.classList.toggle('on',on().includes(e.dataset.r)));re();$$('[data-r]').forEach(e=>e.onclick=()=>{let L=on().slice();const k=e.dataset.r,i=L.indexOf(k);if(i<0)L.push(k);else if(L.length>1)L.splice(i,1);S.low.rows=L.length===8?null:L;re();P&&P.show()})}});}
let P=null;
/* ---------- the stem by eye ---------- */
const KEY=()=>`walk-mm|${screen.width}x${screen.height}@${devicePixelRatio}`;let mmMem=null;
/** Pixels in one real millimeter on this phone, or null until he has laid a card on it. A changed screen or zoom asks again. */
const MMPX=()=>{try{const v=parseFloat(localStorage.getItem(KEY()));if(v>3&&v<12)return v}catch(_){}return mmMem};
const keepMM=v=>{mmMem=v;try{localStorage.setItem(KEY(),v.toFixed(3))}catch(_){}};
let trial=null,ref='card';const CARD=53.98,QUARTER=24.26,DIME=17.91;
/** Two keys that go up and down, held apart; a press moves one step, holding is never needed. */
const PM=(a,b)=>`<div class="pm"><button class="k w" data-d="-1">${a}</button><button class="k w" data-d="1">${b}</button></div>`;
function addPM(a,b,f){$('.ft').insertAdjacentHTML('beforebegin',PM(a,b));$$('[data-d]').forEach(e=>e.onclick=()=>{f(+e.dataset.d);if(navigator.vibrate)navigator.vibrate(6)})}
function drag(el,step,f){let D=null;el.onpointerdown=e=>{if(e.target.closest('button'))return;D={x:e.clientX,n:0};el.setPointerCapture(e.pointerId)};el.onpointermove=e=>{if(!D)return;const n=Math.round((e.clientX-D.x)/step);if(n!==D.n){f(n-D.n);D.n=n}};el.onpointerup=el.onpointercancel=()=>D=null}
function card(){ref='card';trial=trial||MMPX()||6.04;const sh=plain({stage:0,q:'Once on this phone: its true size',photo:`<div class="cal"><div class="cd"><i></i><i></i><p>Lay a bank card here,<br>short edge on this line</p></div></div>`,head:()=>['Lay a card on it','Set the green edges to just show.','It fits'],left:'<button class="k w" data-no>No card</button>',lay:()=>re()});
  function re(){const e=$('.cd');if(!e)return;e.style.width=trial*CARD+'px';e.style.height=Math.min(trial*85.6,$('.sh').offsetTop-20)+'px';$('.cal').style.height=$('.sh').offsetTop-16+'px'}
  addPM('Narrower','Wider',d=>{trial=clamp(trial+d*.5/CARD,4.2,(innerWidth-10)/CARD);re()});drag($('.cal'),4,n=>{trial=clamp(trial+n*.5/CARD,4.2,(innerWidth-10)/CARD);re()});$('[data-no]').onclick=()=>to('wrench');$('[data-n]').onclick=()=>to('coin');re()}
/** The check: a second thing of known size has to fit too. */
function coin(){trial=trial||MMPX()||6.04;plain({stage:0,q:'Check it with a quarter',photo:`<div class="cal"><div class="qt" style="width:${trial*QUARTER}px;height:${trial*QUARTER}px"></div><div class="qt" style="width:${trial*DIME}px;height:${trial*DIME}px"></div><p class="qn"><span>A quarter</span><span>or a dime</span></p></div>`,head:()=>['Does it fill the ring?','No ring showing, nothing over it.','It fills it'],left:'<button class="k w" data-re>Not quite</button>',lay:()=>{$('.cal').style.height=$('.sh').offsetTop-16+'px'}});$('.ft').classList.add('two');$('[data-re]').onclick=()=>to('card','bwd');$('[data-n]').onclick=()=>{keepMM(trial);to('size')}}
const stemIm=mm=>pic['s'+clamp(Math.round(mm),6,15)],STEMW=@@SW@@;
/* things whose size is published: battery makers' largest, the Mint's dime */
const LIKE=v=>v<=6.5?'':v>=9.5&&v<=10.5?'A AAA battery is 9.5 to 10.5 mm.':v>=13.5&&v<=14.5?'A AA battery is 13.5 to 14.5 mm.':v===10?`A ${v} mm wrench just goes over it.`:'';
/** A stem at its true size, and a lane as wide as it: he lays his own stem on the lane. */
function size(){const i=S.pl;let v=S.mm[i]||11;const px=MMPX()||6.04,on=v=>Math.abs(v-8)<=.5||Math.abs(v-12)<=.5?'On the line. Use calipers if you can.':'';const MID=[7,9,11,13.5,15.5];
  let G_=null;const api=page({stage:0,q:`Plant ${i+1} of 3. Lay its stem on the lane`,g:SCALE,photo:`<div class="cal st_"><canvas></canvas><div class="ln"><i></i><i></i></div></div>`,words:WORDS,val:null,def:2,rest:2,step:60,head:()=>[`${v} mm`,on(v)||LIKE(v)||`${WORDS[wordOf(v)]}.`],key:()=>i<2?'Next plant':'Done',put:j=>{if(!G_&&wordOf(v)!==j){v=MID[j];draw_()}},paint:()=>{},left:'<button class="k w" data-wh>Where?</button>'});
  function draw_(){const c=$('.st_ canvas');if(!c)return;const b=$('.st_'),H=$('.sh').offsetTop-16,W=b.clientWidth,d=DPR();b.style.height=H+'px';c.width=W*d;c.height=H*d;c.style.cssText=`width:${W}px;height:${H}px`;const im=stemIm(v);if(!im.complete){im.onload=draw_;return}const g=c.getContext('2d'),m=clamp(Math.round(v),6,15),q=v*px/STEMW[m][0],h=540*q;g.scale(d,d);g.imageSmoothingQuality='high';const x=W*.30-STEMW[m][1]*q;
    /* the bare part of the picture goes on down to the words */
for(let y=0,k=0;y<H;y+=149*q,k++){g.save();if(k%2){g.translate(0,2*y+150*q);g.scale(1,-1)}g.drawImage(im,0,389,720,150,x,y,720*q,150*q);g.restore()}const l=$('.ln');l.style.width=v*px+'px';l.style.left=W*.72-v*px/2+'px'}
  const up=n=>{v=clamp(Math.round((v+n*.5)*2)/2,6,16);G_=1;api.set(wordOf(v));G_=null;api.show();draw_()};
  addPM('Thinner','Thicker',up);const ph=$('.ph');$('[data-wh]').onclick=()=>{S.mm[i]=v;to('spot')};$('[data-n]').onclick=()=>{if(performance.now()-t0<300)return;S.mm[i]=v;if(i<2){S.pl++;to('size')}else to('stem','bwd')};G_=1;api.set(wordOf(v));G_=null;api.show();draw_();new ResizeObserver(()=>c_()).observe(ph);function c_(){if($('.st_')&&!ph.closest('.was'))draw_()}}
/** The point: 6 in. below the tip, and a dollar bill to find it by. */
function spot(){plain({stage:0,q:'Where to measure a tomato',photo:BG()+'<canvas></canvas><svg class="ov"></svg>',head:()=>['6 in. below the tip','Between two leaves. A dollar bill is 6 in.','Back to the stem'],lay(t){$('.ph').H=t+70;const z=strip($('.ph canvas'),'look',6);if(!z)return;const y=n=>z.top+z.side*n/19,cx=z.W/2+z.side*.012,v=$('.ov');v.setAttribute('viewBox',`0 0 ${z.W} ${t+70}`);v.style.height=t+70+'px';const a=y(2.8),b=y(8.8),w=z.side*2.61/19;
    v.innerHTML=`<rect x="${cx+30}" y="${a}" width="${w}" height="${b-a}" rx="4" fill="#dfe8d6" stroke="#5f7d5a" stroke-width="2"/><rect x="${cx+36}" y="${a+6}" width="${w-12}" height="${b-a-12}" rx="3" fill="none" stroke="#7f9b78" stroke-width="1.500"/><text transform="translate(${cx+30+w/2+6} ${(a+b)/2}) rotate(90)" text-anchor="middle" font-size="17" font-weight="600" fill="#2f4a2f">One dollar</text><g stroke-linecap="round"><path d="M${cx-26} ${b}H${cx+26}" stroke="#fff" stroke-width="11"/><path d="M${cx-26} ${b}H${cx+26}" stroke="#c8400c" stroke-width="5"/></g>${PILL(cx-40,b,'Here','end')}`}})}
/** No card, no calipers: three wrenches give the engine's own three borders. */
function wrench(){const N=[8,10,12,14];page({tint:TINT.plant.slice(0,4),stage:0,q:'The smallest wrench that goes over the stem',g:'linear-gradient(90deg,#f7efcf,#d3e8c1 50%,#a9d4b0)',photo:BG()+'<svg class="ov wr"></svg>',words:['8 mm','10 mm','12 mm','None'],say:['Under 8 mm: lean.','8 to 10 mm: a little lean.','10 to 12 mm: balanced.','Over 12 mm: lush or bullish.'],val:null,ask:['Try 8, 10, 12','6 in. below the tip. Don’t force it.'],rest:1,put:j=>S.wr=j,step:90,key:j=>j==null?'Press a word above':'Keep it',wire(){$('[data-n]').onclick=()=>to('cherry')},
  paint:u=>{const v=$('.wr'),t=$('.sh').offsetTop,W=v.clientWidth;v.setAttribute('viewBox',`0 0 ${W} ${t}`);v.style.height=t+'px';const k=(t-190)/26,o=Math.min(12,8+2*u),cx=W/2,cy=84+(t-84)*.40,a=o*k*.52,sr=(u>2.5?13.4:o-1)*k*.5,R=o*k*.5+30;const j=`M${cx-a} ${cy+a*.7}V${cy-a*.75}L${cx-a-20} ${cy-a*.88}Q${cx-R-16} ${cy-a*.6} ${cx-R-10} ${cy+a*.5}Q${cx-R+2} ${cy+R*.98} ${cx-24} ${cy+R+20}V${t+20}H${cx+24}V${cy+R+20}Q${cx+R-2} ${cy+R*.98} ${cx+R+10} ${cy+a*.5}Q${cx+R+16} ${cy-a*.6} ${cx+a+20} ${cy-a*.88}L${cx+a} ${cy-a*.75}V${cy+a*.7}Q${cx} ${cy+a*1.25} ${cx-a} ${cy+a*.7}Z`;
    const sy=u>2.5?cy-a*.75-sr*.8:cy;v.innerHTML=`<defs><linearGradient id="wg"><stop offset="0" stop-color="#8d979b"/><stop offset=".4" stop-color="#dfe5e7"/><stop offset="1" stop-color="#7c878b"/></linearGradient><radialGradient id="sg" cx=".42" cy=".38"><stop offset="0" stop-color="#d9e8b8"/><stop offset=".62" stop-color="#a9c67c"/><stop offset=".9" stop-color="#7a9c50"/><stop offset="1" stop-color="#5f8440"/></radialGradient></defs><path d="${j}" fill="url(#wg)" stroke="#5d676b" stroke-width="2" stroke-linejoin="round"/><text x="${cx}" y="${t-96}" text-anchor="middle" font-size="20" font-weight="600" fill="#22302a">${Math.round(o)}</text><circle cx="${cx}" cy="${sy}" r="${sr}" fill="url(#sg)" stroke="#557a38" stroke-width="2"/>`}})}
/* ---------- outside: press only what is wrong ---------- */
const OUT=[['Fields and tunnel','Front fields, Hill, cuke tunnel','cuke1'],['Flowers','Dahlias and the cutting beds','fl'],['Towers','Water running, roots white','tw'],['A meter that disagrees','Pool Garden: wet, with no run','moist']];
function out(){const n=()=>S.out.length;const show=plain({stage:2,q:'Press what is not right',photo:BG(),over:`<div class="rows jobs outs">${OUT.map((j,i)=>`<button data-o="${i}" class="${S.out.includes(i)?'bad':''}"><span class="ck">!</span><span><b>${j[0]}</b><small>${j[1]}</small></span></button>`).join('')}</div>`,head:()=>[n()?`${n()} to look at`:'Outside',n()?'Each asks for a photo and a spot.':'Look as you pass. No need to stop.',n()?'Next':'All fine']});$$('[data-o]').forEach(b=>b.onclick=()=>{const i=+b.dataset.o,k=S.out.indexOf(i);k<0?S.out.push(i):S.out.splice(k,1);b.classList.toggle('bad',k<0);show()})}
function worked(){""")
# the ticked job says what it saved, with Change beside it
r("$$('[data-t]').forEach(b=>b.onclick=()=>{if(performance.now()-tl<320)return;","const ch=()=>{$('.chg')?.remove();if(!S.done.includes(0))return;const e=document.createElement('button');e.className='chg';e.innerHTML=`${lowText()}<u>Change</u>`;e.onclick=x=>{x.stopPropagation();to('rows')};$('[data-t=\"0\"]').after(e)};ch();$$('[data-t]').forEach(b=>b.onclick=()=>{if(performance.now()-tl<320)return;setTimeout(ch,0);")
r("const pick=j=>{if(j===i)return;i=j;","const pick=j=>{if(j===i)return;i=j;")
r('<div class="pr">${[0,1,2,3,4]','<div class="pr"${H()===\'O\'?\' hidden\':\'\'}>${[0,1,2,3,4]')
r("</i><div class=\"pr\"","</i><div class=\"pr\"")
# ---- the start: carry on where he stopped; outside as a third stop; nothing left behind when a stop is off
i=s.index("function home(){"); j=s.index("function draw(){")
s=s[:i]+"""function home(){const nx=S.over.A?'B':'A',J=S.over.A?jobsA().length:0,st=S.stop,h=(k,a,b)=>`<section data-h="${k}"><img src="${IMG['house'+k]}" alt=""><div><b>House ${k}</b><p>${S.over[k]?(k==='A'?`Walked today. ${J} jobs on Today.`:'Walked today.'):st&&st.h===k?`You stopped at ${PAGES[idx(st.n)][1].toLowerCase()}.`:a}</p>${S.over[k]||(st&&st.h===k)?'':`<p>${b}</p>`}<button class="k ${k===nx&&!S.over[k]?'':'w'}">${S.over[k]?'Change an answer':st&&st.h===k?'Carry on':'Walk House '+k}</button></div></section>`;
  paper(`<div class="ph" style="cursor:default"><div class="hs">${h('A','Leaf mold in bed 3 is still open.','Also today: midday, and soil in bed 3.')}${S.small?'':h('B','No problems open.','Also today: a leak check in bed 2.')+`<button class="osd" data-h="O"><span><b>Outside</b><small>${S.over.O?'Looked at today.':'Fields, flowers, towers, one meter'}</small></span><i>${S.over.O?'Look again':'Look'}</i></button>`}</div></div><div class="hd st_"><div class="wh gl">Walk<i>Monday, June 28</i></div><button class="rd gl sc" aria-label="Scout">${CREST}</button><button class="rd gl" aria-label="Close">${X_}</button></div>`);
  $$('[data-h]').forEach(e=>e.onclick=()=>{if(performance.now()-t0<300)return;const k=e.dataset.h;if(k==='O')return to('out');st&&st.h===k?to(st.n):to(k==='A'?'full':'cuke')})}
"""+s[j:]
r("signs,stem,","signs,stem,size,spot,card,coin,wrench,wire:()=>wire('A'),wireB:()=>wire('B'),lower:()=>lower('A'),lowerB:()=>lower('B'),rows,out,")
r("House ${H()}<i>","${H()==='O'?'Outside':'House '+H()}<i>")
r("return {set,show,paint,clear(){i=null;show()},get i(){return i??o.def}};","return P={set,show,paint,clear(){i=null;show()},get i(){return i??o.def}};")
import numpy as np
from PIL import Image
R=os.path.abspath(H+'/../../../../..'); W={}
for m in range(6,16):
    a=np.array(Image.open(f'{R}/pictures/stem-{m}.webp'))[...,3][430:530]; q=[(np.where(x>235)[0].min(),np.where(x>235)[0].max()) for x in a]
    W[m]=[float(np.median([y-x+1 for x,y in q])),float(np.median([(x+y+1)/2 for x,y in q]))]
r('@@SW@@',str(W))
# ---- smoother: one longer, softer curve for pages (motion rules, Dec 23)
r('.3s cubic-bezier(.25,.8,.3,1)','.42s cubic-bezier(.3,.05,.1,1)',0); r("setTimeout(()=>o.remove(),310)","setTimeout(()=>o.remove(),430)")
r('</style>','''/* ==== round 13 ==== */
.pg:has(.cal,.bed,.rw) .mist{display:none}.pg .ph:has(.bed)>.bg{height:calc(var(--ph) - 88px);opacity:.5}.top.rw{height:calc(var(--ph,100%) - 90px)}
#app .ft{gap:12px}.pr[hidden]{display:none}.ov{position:absolute;left:0;top:0;width:100%;pointer-events:none}canvas.bed{height:auto!important}
.ft.two .k{flex:1 1 0!important;padding:0 8px}.ft.two:has(.nt){flex-wrap:wrap}.ft.two .nt{order:1}.ft.two [data-n]{order:2}.ft.two [data-ow]{order:0;flex:1 0 100%!important;height:56px}
.pm{display:flex;gap:12px;margin-top:14px}#app .pm .k{flex:1;height:58px}
.cal{position:absolute;left:0;right:0;top:0;background:#fff;touch-action:none;overflow:hidden}
.cd{position:absolute;left:50%;bottom:0;transform:translateX(-50%);background:#e9f0e6;border-radius:0 0 14px 14px;border-bottom:3px solid #1f6b41;display:grid;place-items:end center}.cd i{position:absolute;top:0;bottom:0;width:4px;background:#1f6b41}.cd i:first-child{left:-4px}.cd i:nth-child(2){right:-4px}.cd p{padding-bottom:26px;text-align:center;font-size:17px;line-height:23px;font-weight:500;color:#2b4236}
.qt{position:absolute;top:54%;left:34%;transform:translate(-50%,-50%);border-radius:50%;background:#e9f0e6;box-shadow:0 0 0 4px #1f6b41}.qt+.qt{left:73%}.qn{position:absolute;left:0;right:0;top:calc(54% + 92px);display:block;font-size:17px;font-weight:500;color:#2b4236}.qn span{position:absolute;left:34%;transform:translateX(-50%);white-space:nowrap}.qn span+span{left:73%}
.cal.st_{background:linear-gradient(90deg,#f5f8f2 0 54%,#cfdfc8 54%)}.ln{position:absolute;top:0;bottom:0;background:#fff}.ln i{position:absolute;top:0;bottom:0;width:2px;background:#14291f}.ln i:first-child{left:-2px}.ln i+i{right:-2px}
.top.rw{background:#2d4a34}.hq2{position:absolute;left:12px;right:12px;top:86px;bottom:14px;border-radius:18px;background:#f4f6f1;display:grid;grid-template-columns:58px 1fr 1fr;gap:10px 8px;padding:12px 12px 12px 14px;align-items:stretch}.hq2 b{font-size:17px;align-self:center}.hq2 button{border-radius:12px;background:#e0e7dd;color:#2b4236;font-weight:600;font-size:17px;pointer-events:auto;display:flex;align-items:center;justify-content:space-between;padding:0 14px 0 16px;min-height:0}.hq2 .on{background:#74472f;color:#fff}.hq2 i{width:28px;height:28px;border-radius:14px;box-shadow:inset 0 0 0 2px #14291f66;display:grid;place-items:center}.hq2 i svg{width:17px;height:17px;opacity:0}.hq2 .on i{background:#2f7d4f;box-shadow:0 0 0 2px #fff}.hq2 .on i svg{opacity:1}
.rows.jobs>.chg{flex:0 0 56px;min-height:56px;padding:0 18px;justify-content:space-between;font-size:17px;font-weight:500;background:#fff}.chg u{font-weight:600;text-underline-offset:4px}
.rows.outs .ck{font-weight:700;font-size:22px;color:#0000}.rows.outs>.bad{flex:1 1 0;background:#fff}.rows.outs>.bad small{max-height:44px;opacity:1}.rows.outs .bad .ck{background:#c8400c;box-shadow:none;color:#fff}.rows.outs>button{max-height:112px}
.hs .osd{flex:none;height:84px;display:flex;align-items:center;justify-content:space-between;padding:0 12px 0 20px;border-top:4px solid var(--fog);background:#dfe9da;text-align:left}#app .osd b{font-size:20px;line-height:24px;letter-spacing:-.01em}.osd small{font-size:16px;line-height:20px;color:#2b4236}.osd i{font-style:normal;font-weight:600;font-size:17px;background:#fff;border-radius:20px;height:56px;padding:0 22px;display:grid;place-items:center}
@media(max-height:700px){.pm{margin-top:10px}#app .pm .k{height:52px}.hs .osd{height:68px}.osd i{height:50px}.ft.two [data-ow]{height:48px}.rows.jobs.outs small{max-height:18px;white-space:nowrap;text-overflow:ellipsis}.qn{top:calc(54% + 82px)}}
</style>''')
r("w.style.maxHeight=w.style.height=t-70+'px'","w.style.maxHeight=w.style.height=t-70+'px'")
open(H+'/src.html','w').write(s); print('src.html',len(s))
