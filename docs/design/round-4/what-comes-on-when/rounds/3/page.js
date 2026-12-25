// What comes on when, round 4: the same page as round 3, better made. The air and the figures are growing/round-2's own.
const DAY=HOUR.a.slice(48,72).map(x=>x[0]); // House A, July 8, 2026, hour by hour
const INK='#13241c',W=window.WAY||'a',HEAT1='#fcefe7',GOOD='#f2f8f4',BLUES=['#e6eff9','#dce8f6','#d2e1f3','#c8daf0','#bed3ec'];
const LINE={c:'#3f78b5',h:'#d2763a',a:'#7c8b84'}; // a number's own line: blue opens, orange heats, gray tells you
const LO=50,HI=101,T0=6,T1=23;
// a smooth line through every hour's own reading: it never bulges past one
const smooth=P=>{const n=P.length,d=[],m=[];for(let i=0;i<n-1;i++)d[i]=(P[i+1][1]-P[i][1])/(P[i+1][0]-P[i][0]);m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]);
 return`M${P[0].map(v=>v.toFixed(1)).join(' ')}`+P.slice(1).map((p,i)=>{const h=(p[0]-P[i][0])/3;return`C${[P[i][0]+h,P[i][1]+m[i]*h,p[0]-h,p[1]-m[i+1]*h,p[0],p[1]].map(v=>v.toFixed(1)).join(' ')}`}).join('')};
// the day in the house. v, vn: vents by day and by night; ht, hn: heat
const day=(w,h,o)=>{const X=t=>(t-T0)*w/(T1-T0),Y=v=>(HI-v)*h/(HI-LO),cur=smooth(DAY.slice(T0,T1+1).map((y,i)=>[X(T0+i),Y(y)])),E=X(18);
 const bx=(a,z,hi,lo,c)=>`<rect x="${X(a)}" y="${Y(hi).toFixed(1)}" width="${X(z)-X(a)}" height="${(Y(lo)-Y(hi)+.7).toFixed(1)}" fill="${c}"/>`;
 const ln=(a,z,v,k)=>`<path d="M${X(a)} ${Y(v).toFixed(1)}H${X(z)}" stroke="${LINE[k]}" stroke-width="${k=='a'?1.5:2}"/>`;
 let s=[[T0,18,o.ht,o.v],[18,T1,o.hn,o.vn]].map(([a,z,ht,v])=>bx(a,z,ht,LO,HEAT1)+bx(a,z,v,ht,GOOD)+BLUES.map((c,i)=>bx(a,z,i==4?HI:v+4*i+4,v+4*i,c)).join('')).join('');
 s+=`<clipPath id="ab"><rect width="${E}" height="${Y(o.v)}"/></clipPath><path d="${cur}V${h}H0Z" fill="#6fa1d6" clip-path="url(#ab)"/>`;
 s+=ln(T0,T1,98,'a')+ln(T0,T1,55,'a')+ln(T0,18,o.v,'c')+ln(18,T1,o.vn,'c')+ln(T0,18,o.ht,'h')+ln(18,T1,o.hn,'h');
 s+=`<path d="M${E} 0V${h}" stroke="#fff" stroke-width="3"/>`;
 const wd=(v,t,c)=>`<text x="${X(13)}" y="${v}" text-anchor="middle" style="font-size:16px;font-weight:600;fill:${c}">${t}</text>`;
 s+=wd(Math.min(Y(o.v)-12,Y(DAY[13])-14),'Vents open','#1f4d82')+wd((Y(o.v)+Y(o.ht))/2+6,'Nothing runs','#2f6547')+wd(Y(o.ht)+36,'Heater on','#a44d18');
 s+=`<clipPath id="be"><rect width="${X(8)}" height="${h}"/></clipPath><clipPath id="af"><rect x="${X(8)+16}" width="${w}" height="${h}"/></clipPath><path d="${cur}" fill="none" stroke="${INK}" stroke-width="4.200" stroke-linecap="round" stroke-dasharray=".1 9" clip-path="url(#af)"/><path d="${cur}" fill="none" stroke="${INK}" stroke-width="5" clip-path="url(#be)"/>`;
 s+=`<circle cx="${X(8)}" cy="${Y(DAY[8])}" r="9.500" fill="${INK}" stroke="#fff" stroke-width="4"/><text x="${X(8)+16}" y="${Y(DAY[8])+27}" style="font-size:20px;font-weight:600;letter-spacing:-.015em">${Math.round(DAY[8])}° now</text>`;
 return{X,Y,svg:`<svg viewBox="0 0 ${w} ${h}" style="display:block;width:${w}px;height:${h}px;border-radius:16px;font-family:IS;fill:${INK}">${s}</svg>`}};
// what starts where: temperature, color, the things that start there [face, name, what it does], fixed at the thing itself
const ROWS=(v,nv,nh,ht=68)=>[[98,'a',[['alarm','Too hot','alarm above']]],[v,'c',[['louver','Louvers','open above'+(nv?`, ${nv}° at night`:'')],['roof','Roof vent','opens more every 4°']]],[ht,'h',[['heater','Heater','on below'+(nh?`, ${nh}° at night`:'')]]],[55,'a',[['alarm','Too cold','alarm below']]]];
// under the chart: it has a thermostat of its own, nothing here moves it
const BACK=(top,s,nx)=>`<div class="r3" style="top:${top}px;--s:${s}px"><div class="l3" style="margin-top:${-s/2}px">${plate('h',[['backup']],s)}${words([['backup','Backup heater','its own thermostat']])}</div><span class="nn" style="left:${nx}px">${key(40,{fx:1})}</span></div>`;
// a row stands level with its line. Where two would touch they give way evenly, and their lines lean to where they belong
const OFF=-5,place=(R,Y,s,g=8)=>{const up=r=>r[2].length>1?s-OFF:s/2,dn=r=>r[2].length>1?s+OFF:s/2,y=R.map(r=>Y(r[0]));for(let k=0;k<200;k++)for(let i=1;i<R.length;i++){const d=dn(R[i-1])+up(R[i])+g-(y[i]-y[i-1]);if(d>.05){y[i-1]-=d/2;y[i]+=d/2}}return y};
const num=(v,was)=>`<b>${v}°${was?`<s>${was}°</s>`:''}</b>`;
const key=(v,o={})=>o.on?`<span class="sp"><i>${ico('minus',24,INK,3)}</i>${num(v,o.was)}<i>${ico('plus',24,INK,3)}</i></span>`:`<span class="np ${o.fx?'fx':''} ${o.was?'ch':''}">${num(v,o.was)}</span>`;
const plate=(c,L,s)=>`<span class="tl ${c}">${L.map(x=>`<i>${sym(x[0],Math.round(s*.83))}</i>`).join('')}</span>`;
const words=(L)=>`<span>${L.map(x=>`<span class="t3"><b>${x[1]}</b>${x[2]?`<small>${x[2]}</small>`:''}</span>`).join('')}</span>`;
const lead=(w,x,y,L)=>`<svg class="ld" viewBox="0 0 ${w} 10" style="width:${w}px;height:10px">${L.map(([a,b,c,x0])=>`<path d="M${x0??x} ${a.toFixed(1)}H${w-14}L${w} ${b.toFixed(1)}" fill="none" stroke="${LINE[c]}" stroke-width="${c=='a'?1.5:2}" stroke-linejoin="round"/>`).join('')}</svg>`;
// the rows left of the chart. nx: where the numbers stand
const rows=(R,Y,s,w,nx,on=-1,was=0)=>{const y=place(R,Y,s);return lead(w,nx+40,0,R.map((r,i)=>[y[i],Y(r[0]),r[1],r[3]?nx+80:nx+40]))+R.map(([v,c,L,fx],i)=>`<div class="r3" style="top:${y[i].toFixed(1)}px;--s:${s}px"><div class="l3" style="margin-top:${-L.length*s/2+(L.length>1?OFF:0)}px">${plate(c,L,s)}${words(L)}</div><span class="nn" style="left:${nx}px">${key(v,{fx,on:on==i,was:on==i&&was})}</span></div>`).join('')};
// the night's own numbers, at the night's end of the chart: the same key, the same face, the same name
const night=(R,Y,s,was)=>{const y=place(R,Y,s);return`<svg class="ld" viewBox="0 0 24 10" style="width:24px;height:10px">${R.map((r,i)=>`<path d="M0 ${Y(r[0])}L12 ${y[i]}H24" fill="none" stroke="${LINE[r[1]]}" stroke-width="2"/>`).join('')}</svg><b class="nt" style="top:${y[0]-(was[0]?31:26)-34}px">Night</b>`+R.map(([v,c,L],i)=>`<div class="r3" style="top:${y[i].toFixed(1)}px;--s:${s}px"><span class="nn" style="left:22px">${key(v,{was:was[i]})}</span><div class="l3" style="margin-left:123px;margin-top:${-L.length*s/2+(L.length>1?OFF:0)}px">${plate(c,L,s)}${words(L)}</div></div>`).join('')};
const SETS={v:80,vn:77,ht:68,hn:65,...(window.TEST||{})};
// laptop
const SW=462,NX=242,NW=280,CW=1659-48-SW-NW,CH3=432,D3=day(CW,CH3,SETS);
// the bar and the row of places as every page of this round has them (parts/parts.js)
const G4='#1f6b41',barT=on=>`<div class="bar"><span class="fm">Little River<small>2027</small></span>${['Today','Plan','Nursery','Houses & Fields','Harvest','Crops'].map(w=>`<a class="${w==on?'on':''}">${w.replace('&','&amp;')}</a>`).join('')}<span class="g1"></span><a>${ico('find',20)}Find</a><a>Loose ends <span class="nbd">3</span></a><a>${ico('undo',20)}Undo</a><a class="sc">${crest(28)}Scout ${ico('mic',20,G4)}</a></div>`;
const PLACES=[['Overview',''],['House A','<span>76°</span>'],['House B','<em class="ho">to 94° today</em><span>77°</span>'],['Glass house','<span>75°</span>'],['Cuke Tunnel','<em>water ideal</em>'],['Fields','<em class="ho">7 dry by Sunday</em>'],['Equipment','<em class="ho">1 offline</em>'],['Pests','<em class="ho">2 high</em>']];
const placesT=on=>`<div class="plc" style="grid-template-columns:${PLACES.map(p=>p[0]=='Overview'?'112px':p[0]=='House B'?'1.4fr':'1fr').join(' ')}">${PLACES.map(p=>`<a class="${p[0]==on?'on':''}">${p[0]}${p[1]?`<i class="f">${p[1]}</i>`:''}</a>`).join('')}</div>`;
const lapT=(h,b)=>frame(1707,842,`${barT('Houses & Fields')}${placesT('House A')}<div class="hh">${h}</div>${b}`);
// what the change does today, and the two keys beside it
const LINES=[`Today the vents open at <em>noon</em>, not 10 am`,`At ${SETS.v}°, not 78°. At night ${SETS.vn}°, not 75°`];
const SAY=`<div class="f3"><span class="g1"><b>${LINES[0]}</b><span>${LINES[1]}</span></span><span class="k c">Cancel</span><span class="k g">Send to House A</span></div>`;
const laptop=lapT(`<span class="k bk">${ico('l',20)}House A</span><h2>What comes on when</h2><span class="g1"></span><span class="k">Weather</span><span class="k">Damp air<small class="hot">39 hours</small></span>`,
`<div class="pg" style="grid-template-columns:1fr"><div class="w c3">${SAY}<div style="position:relative;height:${CH3+76}px"><div class="s3" style="width:${SW}px">${rows(ROWS(SETS.v,0,0,SETS.ht),D3.Y,54,SW,NX,1,78)}${BACK(CH3+43,54,NX)}</div>
<div style="position:absolute;left:${SW}px;top:0">${D3.svg}${[[6,'Day, 6 am'],[12,'Noon'],[18,'Night, 6 pm']].map(([t,q])=>`<span class="x3" style="top:${CH3+8}px;left:${D3.X(t)+(t==18?2:0)}px;${t==12?'transform:translateX(-50%)':''}">${q}</span>`).join('')}<div style="position:absolute;left:${CW}px;top:0;width:${NW}px">${night([[SETS.vn,'c',[['louver','Louvers'],['roof','Roof vent']]],[SETS.hn,'h',[['heater','Heater']]]],D3.Y,54,[75])}</div></div></div>
</div></div>`);
// phone: the same settings beside the same colors, at this minute
const PHH=522,PCH=588,PS=54,PW=366-PS,PY=v=>(HI-v)*PHH/(HI-LO),pb=(a,z,c)=>`<rect y="${PY(z).toFixed(1)}" width="${PS}" height="${(PY(a)-PY(z)+.7).toFixed(1)}" fill="${c}"/>`;
const strip3=(v,ht)=>`<svg viewBox="0 0 ${PS} ${PHH}" style="position:absolute;right:0;top:0;width:${PS}px;height:${PHH}px;font-family:IS;fill:#fff">${pb(LO,ht,HEAT1)+pb(ht,v,GOOD)+BLUES.map((c,i)=>pb(v+4*i,i==4?HI:v+4+4*i,c)).join('')}${[[98,'a'],[v,'c'],[ht,'h'],[55,'a']].map(([q,k])=>`<path d="M0 ${PY(q)}H${PS}" stroke="${LINE[k]}" stroke-width="${k=='a'?1.5:2}"/>`).join('')}<rect x="4" y="${PY(75.9)-(v<79?14:22)}" width="${PS-8}" height="44" rx="13" fill="${INK}"/><text x="${PS/2}" y="${PY(75.9)+(v<79?5.500:-2.500)}" text-anchor="middle" style="font-size:20px;font-weight:600">76°</text><text x="${PS/2}" y="${PY(75.9)+(v<79?21.500:13.500)}" text-anchor="middle" style="font-size:13px;font-weight:600">now</text></svg>`;
const HEAD=`<div class="hdp"><i>${ico('l',22)}</i><h1>What comes on when<small>House A</small></h1></div>`;
const noBadge=h=>h.replace('<em class="nb">3</em>','');
const phone3=(R,v,ht,keys,on=-1,was=0)=>noBadge(pho(`${HEAD}<div class="pc p3" style="height:${PCH}px"><div class="s3" style="width:${PW}px">${rows(R,PY,47,PW,PW-74,on,was)}${on<0?BACK(PHH+33,47,PW-74):`<div class="say" style="top:${PHH}px"><b>${LINES[0]}</b><span>${LINES[1]}</span></div>`}</div>${strip3(v,ht)}</div>`,keys));
const R1=ROWS(78,75,65),R2=ROWS(SETS.v,0,SETS.hn,SETS.ht);R2[1][2]=[['louver','Louvers'],['roof','Roof vent']];
document.body.innerHTML=`<div class="sheet" style="width:2300px"><div style="display:flex;gap:40px;align-items:flex-start">${laptop}${phone3(R1,78,68,keys3(['Settings','Weather','Damp air'],0))}</div>${phone3(R2,SETS.v,SETS.ht,`<div class="pk"><div class="d2"><span class="k c">Cancel</span><span class="k g">Send to House A</span></div></div>`,1,78)}</div>`;
