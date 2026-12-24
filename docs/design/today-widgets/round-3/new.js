// Today: the work stands on the farm where it is done. One big thing for now at the left, the whole list in a drawer.
const im=k=>`<img src="${WHERE[k]}" alt="">`;
const JOBS=[['Late',1,[['chameleon','Chameleon kale','Sow. Berry Patch',3,'trays','Since Tuesday',1],['deltastar','Cucumbers','Pull out. House B',80,'plants','After 11 am']]],
['Pick',0,[['salanova','Salanova','Both tower rows',265,'heads',''],['deltastar','Cucumbers','For Harbor Café',20,'lb','67 lb behind',1],['sunorange','Tomatoes','Front Field South','','as ripe','']]],
['Set out',0,[['salanova','Salanova','Tower Row 2',294,'plants','']]],
['Sow',0,[['salanova','Salanova','385 seeds',4,'sheets','135 seeds short',1]]],
['Treat',0,[['kardinata','Thrips','House A, bed 2','','','']]]];
const row=(r,ph)=>`<div class="r">${im(r[0])}<p>${r[1]}<small${ph&&r[6]?' style="color:var(--hot);font-weight:600"':''}>${ph&&r[6]&&r[5]?r[5]:r[2]}</small></p><span class="n">${r[3]} <small>${r[4]}</small></span><span class="s ${r[6]?'h':''}">${r[5]}</span><i class="o"></i></div>`;
const tt=ph=>`<div class="tt">${JOBS.map(g=>`<div class="gp ${g[1]?'h':''}"><div class="v">${g[0]}</div><div>${g[2].map(r=>row(r,ph)).join('')}</div></div>`).join('')}</div>`;
const W7=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const day=ph=>`<div class="day"><h2>Thursday, July 8<span>2 of 8 are late</span></h2><div class="wk">${W7.map((d,i)=>`<span class="${i==3?'on':''}">${d} <b>${i+5}</b></span>`).join('')}</div>${tt(ph)}</div>`;
const A=(v,a=40,b=110)=>(135+(v-a)/(b-a)*270)*Math.PI/180,P=(c,r,t)=>[(c[0]+r*Math.cos(t)).toFixed(1),(c[1]+r*Math.sin(t)).toFixed(1)];
const ln=(c,r0,r1,t,w,k)=>{const p=P(c,r0,t),q=P(c,r1,t);return`<path d="M${p}L${q}" stroke="${k}" stroke-width="${w}" stroke-linecap="butt"/>`};
const arc=(c,r,a,b,w,k)=>`<path d="M${P(c,r,A(a))}A${r} ${r} 0 ${A(b)-A(a)>Math.PI?1:0} 1 ${P(c,r,A(b))}" fill="none" stroke="${k}" stroke-width="${w}"/>`;
const sub=(x,y,n,v,lo,hi)=>{const c=[x,y],r=37;let s=`<circle cx="${x}" cy="${y}" r="${r}" fill="#f1f5f2"/>`;for(let t=40;t<=110;t+=10)s+=ln(c,r-7,r-2,A(t),1.4,'#13241c');return s+arc(c,r-4.5,lo,hi,5,'#a9cdb5')+ln(c,r-13,r-1,A(v),3.4,'#13241c')+`<text x="${x}" y="${y+6}" class="a">${v}°</text><text x="${x}" y="${y+r+17}" class="b">${n}</text>`};
const face=(z,ph)=>{const c=[150,150];let s='<circle cx="150" cy="150" r="149" fill="#fff"/>';for(let t=40;t<=110;t++){const m=t%10==0,h=t%5==0;s+=ln(c,m?121:h?128:133,143,A(t),m?2.6:1.1,'#13241c');if(m&&t>40&&t<110&&!(ph&&t%20))s+=`<text x="${P(c,107,A(t))[0]}" y="${+P(c,107,A(t))[1]+5}" class="c">${t}</text>`}
return`<svg class="${ph?'pf':''}" width="${z}" height="${z}" viewBox="0 0 300 300">${s}${arc(c,138,66,80,10,'#a9cdb5')}${arc(c,138,80,94,3,'#c8400c')}${ln(c,126,146,A(94),5,'#c8400c')}${ln(c,88,145,A(77),5.5,'#13241c')}<text x="153" y="140" class="d">77°</text><text x="150" y="80" class="e">House B</text>${sub(104,196,'House A',76,68,78)}${sub(196,196,'Glass',75,60,80)}</svg>`};
const ask=`<div class="ask"><div><b>7 zones will be too dry by Sunday</b><small>Water them 45 to 60 min longer on Saturday</small></div><button class="k">No</button><button class="k g">Yes, water longer</button></div>`;

const map=(id,w,h,st)=>`<div class="map" id="${id}" style="width:${w}px;height:${h}px;${st}"><canvas></canvas><svg class="st" width="${w}" height="${h}"></svg></div>`;
// a job on the farm: photo, figure, words, where the pill stands (ground units), where its line ends, late
const ON=[['chameleon','3 trays','kale',143,150,143,186,1],['sunorange','Tomatoes','as ripe',611,222,611,198],['salanova','4 sheets','135 seeds short',1038,190,1006,312,2],['deltastar','20 lb','for Harbor Café',690,540,803,540],['kardinata','Thrips','bed 2',866,462,880,494],['salanova','265 heads','',846,632,941,606],['salanova','294','to set out',1010,632,950,606],['deltastar','80 plants','after 11',1046,462,998,494,1]];
const pill=(p,i,on)=>`<span class="jb ${p[7]==1?'late':''} ${on==i?'on':''}" style="left:${X(p[3])}px;top:${Y(p[4])}px">${im(p[0])}<b>${p[1]}</b>${p[2]?`<span class="${p[7]==2?'h':''}">${p[2]}</span>`:''}</span>`;
const S=1.1,X=u=>(u-583)*S+641.5,Y=u=>(u-350)*S+391;
const bar=`<div class="bar"><b>Little River</b><span class="on">Today</span><span>Plan</span><span>Nursery</span><span>Houses &amp; fields</span><span>Harvest</span><span>Crops</span><span class="g"></span><span>Find</span><span>Loose ends <i>3</i></span><span>Undo</span><span>Saved</span><span>Scout</span></div>`;
const top=(t='Thursday, July 8',c='8 jobs, <i>2 late</i>',n=5,o=3)=>`<h2>${t}</h2><p class="c"><span>${c}</span>${c=='No jobs'?'':'<u>See the list</u>'}</p><div class="wk">${W7.map((d,i)=>`<span class="${i==o?'on':''}">${d[0]}<b>${i+n}</b></span>`).join('')}</div>`;
const doors=z=>`<div class="now"><div class="fc">${face(z)}</div><h3>Open both doors by 9</h3><p>House B will reach 94° today</p><button class="k g">Both doors are open</button></div>`;
const kale=`<div class="now"><div class="hg">3<small>trays</small><img class="ph0" src="${WHERE.chameleon}" alt=""></div><h3>Sow Chameleon kale</h3><p>For the Berry Patch, <i>late since Tuesday</i></p><button class="k g">Sown</button><button class="k">Put it off</button></div>`;
const then=(b='7 zones will be too dry by Sunday')=>`<div class="then"><b>${b}</b><span>Scout asks next</span></div>`;
const jan=`<div class="now"><div class="hg">7<small>days</small></div><h3>Then you start sowing</h3><p>7 sowings January 18, <i>no seed yet</i></p><div class="sd">${['cannes','potomac','frappe','butterfly','stoxrose','stoxpink','stoxsilver'].map(im).join('')}</div><button class="k g">Order all 7</button><button class="k">I have some</button></div>`;
const lap=(id,now,x='',t=top(),th=then())=>`<div class="lap" data-m="${id}">${map(id,1283,782,'left:424px;top:60px')}${bar}<div class="lc">${t}${now}${th}</div>${x}</div>`;
const list=`<div class="vl"></div><aside class="dr l"><h3>Thursday, July 8</h3>${tt()}</aside>`;
const phone=b=>`<div class="ph"><div class="st">7:05</div>${b}<div class="nav"><span class="on">Today</span><span>Map</span><span>Houses</span><span>Harvest</span><span>More</span></div></div>`;
document.body.innerHTML=`<div class="sheet"><h1>Today: the work stands where it is done</h1><p class="ld">One big thing for now. The rest waits on the farm.</p>${lap('m1',doors(330))}
<div class="two"><div><h4>Doors open: the next one comes up</h4><div class="mini">${lap('m2',kale)}</div></div><div><h4>The list, in a drawer</h4><div class="mini">${lap('m3',doors(330),list)}</div></div></div>
<div class="phs"><div><h4>Phone</h4>${phone(`<div class="lc">${top()}${doors(300)}${then()}</div>`)}</div><div><h4>Further down</h4>${phone(`<div class="day">${tt(1)}</div>`)}</div><div style="margin-left:-15px"><h4>January 11: nothing to do yet</h4><div class="mini">${lap('m4',jan,'',top('Monday, January 11','No jobs',11,0),then('4 beds have no crop all year'))}</div></div></div>
<p class="ex">Examples, not your figures: house settings and temperatures, soil, orders, problems, what is picked or late. The rest is from your plan.</p></div>`;
async function maps(){await document.fonts.load('640 15px IS');const T=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=()=>{};
 for(const[id,on]of[['m1',7],['m2',0],['m3',-1],['m4',-1]]){const m=document.getElementById(id),c=m.querySelector('canvas');const r=farmPic(c,{W:1283,H:782,s:S,x:583,y:350,dpr:2,ground:'sage',D:id=='m4'?11:188});if(r&&r.then)await r;c.style.width='1283px';c.style.height='782px';
 const L=id=='m4'?[]:ON;m.querySelector('svg').innerHTML=L.map(p=>`<path d="M${X(p[3])} ${Y(p[4])}L${X(p[5])} ${Y(p[6])}" stroke="#fff" stroke-width="3"/><circle cx="${X(p[5])}" cy="${Y(p[6])}" r="4.5" fill="#fff"/>`).join('');m.insertAdjacentHTML('beforeend',L.map((p,i)=>pill(p,i,id=='m2'?0:-1)).join(''))}}
