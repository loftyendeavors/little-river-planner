// His trays. January 18: seven varieties, seeds of one sowing, worked out from the season's totals (README). April 12 to 18: as the kept Nursery holds it.
const F={can:'#d2a673',pot:'#dccd9b',fra:'#dfbdb2',mad:'#bf7d6b',ros:'#a7656f',pin:'#e0b5ae',sil:'#c9b49c'};
// photo, variety, crop, color, rows, seeds
const V={can:['cannes','Cannes Mix II-III','Snapdragon',F.can,12],pot:['potomac','Potomac Mix Custom','Snapdragon',F.pot,4],fra:['frappe','Double Frappe Apricot 2','Snapdragon',F.fra,4],mad:['madame','Madame Butterfly Rose','Snapdragon',F.mad,4],ros:['stoxrose','StoX Deep Rose','Stock',F.ros,4],pin:['stoxpink','StoX Rose Pink','Stock',F.pin,4],sil:['stoxsilver','StoX Silver','Stock',F.sil,4]};
const JT=[['can','pot'],['fra','mad'],['ros','pin','sil']];
const rowsOf=t=>{let r=0;return t.map(k=>{const a=r+1;r+=V[k][4];return[k,a,r]})},seedsOf=t=>t.reduce((n,k)=>n+V[k][4]*8,0);
// one tray, every cell. parts [[color, rows]], o: s cell, g gap, stop rows sown, dots seeds a cell, num row numbers, hh cell height
let uid=0;
const DKT='#2b4037';
const big=(cols,rows,parts,o={})=>{const s=o.s||20,h=o.hh||s,g=o.g??4,m=o.m??8,x0=o.num?26:0,W=cols*(s+g)-g+2*m,Ht=rows*(h+g)-g+2*m;let q=`<rect x="${x0}" width="${W}" height="${Ht}" rx="${Math.min(12,m+3)}" fill="${DKT}"/>`,r=0;
 for(const[c,n]of parts)for(let j=0;j<n;j++,r++){const y=m+r*(h+g),off=o.stop!=null&&r>=o.stop;for(let k=0;k<cols;k++){const x=x0+m+k*(s+g);q+=`<rect x="${x}" y="${y}" width="${s}" height="${h}" rx="${s*.2}" fill="${c||'#3a5147'}" ${off&&c?'opacity=".38"':''}/>`;if(o.dots&&c&&!off){const P=o.dots==1?[[.5,.5]]:o.dots==2?[[.33,.5],[.67,.5]]:[[.5,.3],[.3,.66],[.7,.66]];q+=P.map(p=>`<circle cx="${x+p[0]*s}" cy="${y+p[1]*h}" r="${Math.min(s,h)*.085}" fill="#13241c" opacity=".72"/>`).join('')}}}
 if(o.num)for(let i=0;i<(o.nrows||rows);i++)q+=`<text x="18" y="${m+i*(h+g)+h/2+5}" text-anchor="end" style="font:${o.stop===i+1?600:400} 13px IS;fill:${o.stop===i+1?C.ink:C.mut}">${i+1}</text>`;
 if(o.stop&&o.stop<rows){const y=m+o.stop*(h+g)-g/2;q+=`<path d="M${x0-2} ${y}H${x0+W+2}" stroke="#fff" stroke-width="4"/><path d="M${x0-2} ${y}H${x0+W+2}" stroke="${G}" stroke-width="2"/>`}
 if(o.tick)for(const[a,z]of o.tick){const y=m+(a-1)*(h+g)+((z-a+1)*(h+g)-g)/2,x=x0+W/2;q+=`<circle cx="${x}" cy="${y}" r="17" fill="#fff"/><path d="m${x-7} ${y+1} 5 5 9-10" fill="none" stroke="${G}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`}
 return`<svg viewBox="${o.num?0:0} 0 ${x0+W+(o.num?2:0)} ${Ht}" width="${x0+W+(o.num?2:0)}" height="${Ht}" style="display:block;flex:none;overflow:visible">${q}</svg>`};
// a tray too small for cells: bands of color, the empty part dark
const sm=(rows,parts,h=40)=>mini(rows,parts,h);
const line=(ic,t,k,c='')=>`<div class="sl ${c}"><div class="s1">${ic}<p>${t}</p></div><div class="s2">${k}</div></div>`;
const packet=pkt(0,34);
const TABS=['This week','Benches','Live trays','Supplies'];
const barN=()=>b6('Nursery','',B6,{late:0,loose:1}).replace('Houses &amp; fields','Houses &amp; Fields');
const kk2=(ic,t,c='')=>`<span class="k ${c}">${ic?ico(ic,18):''}${t}</span>`;
const headN=(t,s,tab,keys)=>`<div class="hd1 hn"><span class="t"><span>${t}</span>${s?`<small>${s}</small>`:''}</span><span class="tabs">${TABS.map(x=>`<i class="${x==tab?'on':''}">${x}</i>`).join('')}</span><span class="f" style="gap:8px">${keys}</span></div>`;
const lapN=(h,head,body,o={})=>`<div class="lap" style="height:${h}px">${barN()}${head}${body}${o.fold?`<div class="ends" style="top:842px"></div>`:''}</div>`;
// the days: what is on each, in words
const daysN=(a,from,td,o={})=>`<div class="dd dn6">${a.map((x,i)=>`<div class="d ${i==(o.on??td)?'on':''} ${x?'':'no'} ${i==td?'td':''}"><span>${i==td?'Today':DL[i]}</span><b>${from+i}</b><em class="${x&&/late/.test(x[1])?'lt6':''}">${x?`${x[0]?ico(x[0],18):''}${x[1]}`:''}</em></div>`).join('')}</div>`;
const chipc=c=>`<i class="cc" style="background:${c}"></i>`;
const nav6=(td='Today')=>`<span class="grp">${kk('l','','sq')}<span class="k">${td}</span>${kk('r','','sq')}</span>`;
// a group: the day, the tray you fill, what goes in it, one key
const grp6=(g,first)=>`<section class="g6 ${g.c||''}"${g.m||''}><div class="rl ${g.day?'':'e'}">${g.day?`<b class="${g.late?'hot':''}">${g.day}</b>${g.ds?`<small class="${g.late?'hot':''}">${g.ds}</small>`:''}`:''}</div><div class="ty ${g.tall?'tl':''}">${g.pic&&!g.tall&&g.first?g.pic:''}<div class="tn"><b>${g.t}</b><small>${g.s}</small>${g.under||''}</div></div><div class="rw">${g.rows.join('')}</div><div class="to6">${(g.to||[]).map(x=>`<p><b>${x[0]}</b><small>${x[1]}</small></p>`).join('')}</div><div class="kx ${g.kc||''}">${g.key}</div></section>`;
// the phone's parts
const headP=(t,s,keys,cr=1)=>`<div class="h3"><span class="tt"><b>${t}</b><small>${s}</small></span>${keys}${cr?crest():''}</div>`;
const pk6=(t,c='')=>`<span class="pk ${c}">${t}</span>`;
const ft6=(...a)=>`<div class="ft3">${a.map(x=>pk6(x)).join('')}</div>`;
const li6=(ph,t,s,r)=>`<div class="nx6">${ph}<p><b>${t}</b><small>${s}</small></p>${r||''}</div>`;
