// What comes on when, round 3. The start is growing/round-2/2-air.js; the frame, the air and the figures are its own.
const DAY=HOUR.a.slice(48,72).map(x=>x[0]); // House A, July 8, 2026, hour by hour
const INK='#13241c',HEAT1='#fae3d6',HEAT2='#f4cbb3',GOOD='#e9f3ed',BLUES=['#e1ebf7','#d0e0f2','#bcd3ec','#a7c4e5','#93b5de'];
const LO=36,HI=102,T0=6,T1=23;
// a smooth line through every hour's own reading: it never bulges past one
const smooth=P=>{const n=P.length,d=[],m=[];for(let i=0;i<n-1;i++)d[i]=(P[i+1][1]-P[i][1])/(P[i+1][0]-P[i][0]);m[0]=d[0];m[n-1]=d[n-2];for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:2*d[i-1]*d[i]/(d[i-1]+d[i]);
 return`M${P[0].map(v=>v.toFixed(1)).join(' ')}`+P.slice(1).map((p,i)=>{const h=(p[0]-P[i][0])/3;return`C${[P[i][0]+h,P[i][1]+m[i]*h,p[0]-h,p[1]-m[i+1]*h,p[0],p[1]].map(v=>v.toFixed(1)).join(' ')}`}).join('')};
// the day in the house. v, vn: vents by day and by night; ht, hn: heat
const day=(w,h,o)=>{const X=t=>(t-T0)*w/(T1-T0),Y=v=>(HI-v)*h/(HI-LO),cur=smooth(DAY.slice(T0,T1+1).map((y,i)=>[X(T0+i),Y(y)]));
 const bx=(a,z,hi,lo,c)=>`<rect x="${X(a)}" y="${Y(hi).toFixed(1)}" width="${X(z)-X(a)}" height="${(Y(lo)-Y(hi)+.7).toFixed(1)}" fill="${c}"/>`;
 let s=[[T0,18,o.ht,o.v],[18,T1,o.hn,o.vn]].map(([a,z,ht,v])=>bx(a,z,ht,40,HEAT1)+bx(a,z,40,LO,HEAT2)+bx(a,z,v,ht,GOOD)+BLUES.map((c,i)=>bx(a,z,i==4?HI:v+4*i+4,v+4*i,c)).join('')).join('');
 s+=`<path d="M${X(18)} 0V${h}" stroke="#fff" stroke-width="3"/>`;
 s+=[98,55].map(v=>`<path d="M0 ${Y(v)}H${w}" stroke="${INK}" stroke-width="1.500" opacity=".5"/>`).join('');
 s+=`<clipPath id="ab"><rect width="${X(18)}" height="${Y(o.v)}"/></clipPath><clipPath id="be"><rect width="${X(8)}" height="${h}"/></clipPath><path d="${cur}V${h}H0Z" fill="#4c86c0" opacity=".55" clip-path="url(#ab)"/>`;
 s+=`<path d="${cur}" fill="none" stroke="#4d6157" stroke-width="4.500" stroke-linecap="round" stroke-dasharray="9 10"/><g clip-path="url(#be)"><path d="${cur}" fill="none" stroke="${INK}" stroke-width="6"/></g>`;
 s+=`<circle cx="${X(8)}" cy="${Y(DAY[8])}" r="11" fill="${INK}" stroke="#fff" stroke-width="4"/><text x="${X(8)+22}" y="${Y(DAY[8])+27}" style="font-size:21px;font-weight:680;letter-spacing:-.01em">${Math.round(DAY[8])}° now</text><text x="${X(8)+104}" y="${Y(DAY[8])+27}" style="font-size:17px;fill:#3c4c44">nothing runs</text>`;
 return{X,Y,svg:`<svg viewBox="0 0 ${w} ${h}" style="display:block;width:${w}px;height:${h}px;border-radius:16px;font-family:IS;fill:${INK}">${s}</svg>`}};
const step=v=>`<span class="sp"><i>${ico('minus',24,INK,3)}</i><b>${v}°</b><i>${ico('plus',24,INK,3)}</i></span>`;
// what starts where: temperature, color, the things that start there [face, name, what it does], fixed at the thing itself
const ROWS=(v,nv,nh)=>[[98,'a',[['alarm','Too hot','alarm above']]],[v,'c',[['louver','Louvers','open above'+(nv?`, ${nv}° at night`:'')],['roof','Roof vent','opens more every 4°']]],[68,'h',[['heater','Heater','on below'+(nh?`, ${nh}° at night`:'')]]],[55,'a',[['alarm','Too cold','alarm below']]],[40,'h',[['backup','Backup heater','its own thermostat']],1]];
// the number stands level with its line. Two things on one number share a face plate; it moves up a little when the row under it is near
const rows=(R,Y,s,on,was)=>R.map(([v,c,L,fx],i)=>{const h=L.length*s,nx=R[i+1],up=L.length>1&&nx?Math.max(0,h/2+s/2+8-(Y(nx[0])-Y(v))):0;return`<div class="r3" style="top:${Y(v).toFixed(1)}px;--s:${s}px"><div class="l3" style="margin-top:${-h/2-up}px"><span class="tl ${c}">${L.map(x=>`<i>${sym(x[0],s*.8)}</i>`).join('')}</span><span>${L.map(x=>`<span class="t3"><b>${x[1]}</b><small>${x[2]}</small></span>`).join('')}</span></div>${on==i?`<span class="f" style="gap:14px"><s>${was}°</s>${step(v)}</span>`:`<span class="np ${fx?'fx':''}">${v}°</span>`}<u></u></div>`}).join('');
// the night's own numbers, at the night's end of the chart: the same key, the same face
const NW=172,night=(L,Y)=>L.map(([v,c,F,ch],i)=>`${i?'':`<b class="nt" style="top:${Y(v)-F.length*22-34}px">Night</b>`}<div class="n3" style="top:${Y(v)}px"><u></u><span class="np ${ch?'ch':''}">${v}°</span><span class="tl ${c}" style="--s:44px">${F.map(k=>`<i>${sym(k,35)}</i>`).join('')}</span></div>`).join('');
// laptop
const SW=506,CW=1659-48-SW-NW,CH3=482,D3=day(CW,CH3,{v:80,vn:77,ht:68,hn:65});
const laptop=lap('House A',`${back('House A')}<h2>What comes on when</h2><span class="g1"></span><span class="k">Weather</span><span class="k">Damp air<small class="hot">39 hours</small></span>`,
`<div class="pg" style="grid-template-columns:1fr"><div class="w c3"><div style="position:relative;height:${CH3+34}px"><div class="s3" style="width:${SW}px">${rows(ROWS(80),D3.Y,60,1,78)}</div>
<div style="position:absolute;left:${SW}px;top:0">${D3.svg}${[[6,'Day, 6 am'],[12,'Noon'],[18,'6 pm']].map(([t,q])=>`<span class="x3" style="top:${CH3+8}px;left:${D3.X(t)+(t==18?2:0)}px;${t==12?'transform:translateX(-50%)':''}">${q}</span>`).join('')}<div style="position:absolute;left:${CW}px;top:0;width:${NW}px">${night([[77,'c',['louver','roof'],1],[65,'h',['heater']]],D3.Y)}</div></div></div>
<div class="f3"><span class="g1"><b>Vents open at 80°, not 78°</b><span>Today they open at noon, not 10 am</span></span><span class="k o">Cancel</span><span class="k g">Send to House A</span></div></div></div>`);
// phone: the same settings beside the same colors, at this minute
const PHH=566,PS=54,PY=v=>(HI-v)*PHH/(HI-LO),pb=(a,z,c)=>`<rect y="${PY(z).toFixed(1)}" width="${PS}" height="${(PY(a)-PY(z)+.7).toFixed(1)}" fill="${c}"/>`;
const phone3=pho(`${nav2('House A','What comes on when')}<div class="pc p3" style="height:${PHH}px"><div class="s3" style="width:${358-PS}px">${rows(ROWS(78,75,65),PY,47,-1)}</div><svg viewBox="0 0 ${PS} ${PHH}" style="position:absolute;right:0;top:0;width:${PS}px;height:${PHH}px;font-family:IS;fill:#fff">${pb(LO,40,HEAT2)+pb(40,68,HEAT1)+pb(68,78,GOOD)+BLUES.map((c,i)=>pb(78+4*i,i==4?HI:82+4*i,c)).join('')}${[98,55].map(v=>`<path d="M0 ${PY(v)}H${PS}" stroke="${INK}" stroke-width="1.500" opacity=".5"/>`).join('')}<rect x="3" y="${PY(75.9)-15}" width="${PS-6}" height="46" rx="14" fill="${INK}"/><text x="${PS/2}" y="${PY(75.9)+5}" text-anchor="middle" style="font-size:19px;font-weight:680">76°</text><text x="${PS/2}" y="${PY(75.9)+21.500}" text-anchor="middle" style="font-size:14px;font-weight:560">now</text></svg></div>`,keys3(['Settings','Weather','Damp air'],0));
document.body.innerHTML=`<div class="sheet" style="width:2300px"><div style="display:flex;gap:40px;align-items:flex-start">${laptop}${phone3}</div></div>`;
