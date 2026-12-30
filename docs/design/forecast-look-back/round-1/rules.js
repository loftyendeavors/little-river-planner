/* What a season's records say of each crop, worked out from data.js. A week held when what was picked came to at least 85% of what was forecast:
 * a promise kept, give or take what the planner's Picked already calls on forecast. */
const LEADS=7,HELD=.85,MOST=.8,OFF=.15;
const NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten'],word=n=>NUM[n]||String(n),low=s=>s.toLowerCase(),big=n=>Math.round(n).toLocaleString('en-US'),sum=l=>l.reduce((a,b)=>a+b,0);
const dayOf=(c,i)=>new Date(Date.parse(c.from+'T00:00Z')+i*6048e5),date=(d,o)=>d.toLocaleDateString('en-US',{timeZone:'UTC',...o}),short=(c,i)=>date(dayOf(c,i),{month:'short',day:'numeric'});
const weeksAhead=k=>`${low(word(k))} ${k===1?'week':'weeks'}`;
for(const c of CROPS){
 c.weeks=c.picked.map((_,i)=>i).filter(i=>Math.max(c.picked[i],...c.said.map(l=>l[i]))>=2);
 c.held=c.said.map(l=>c.weeks.filter(i=>c.picked[i]>=HELD*l[i]).length);
 c.off=c.said.map(l=>sum(c.picked)/sum(l)-1);
 c.good=0;while(c.good<LEADS&&c.held[c.good]>=MOST*c.weeks.length)c.good++;
 /* off to the same side however early it is asked: nothing the season did, but the yield the plan is made with */
 c.kind=c.off.every(x=>x<=-OFF)||c.off.every(x=>x>=OFF)?'yield':c.good<LEADS?'later':'good';
 c.by=Math.round(Math.abs(c.off[LEADS-1])*100)}
const EVERY=48,WELL=EVERY-CROPS.filter(c=>c.kind!=='good').length;
const TICK='<svg class=i viewBox="0 0 24 24"><path d="m5 12.500 4.500 4.500L19 7.500"/></svg>',BACK='<svg class=i viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>';
const bare=new Set(),pic=c=>bare.has(c.id)?`<span class=letter aria-hidden=true>${c.name[0]}</span>`:`<img src="${(window.PHOTOS||{})[c.id]||`photos/${c.id}.jpg`}" alt="" data-pic=${c.id}>`;
document.addEventListener('error',e=>{const id=e.target.dataset?.pic;if(id&&!bare.has(id)){bare.add(id);for(const el of document.querySelectorAll(`[data-pic="${id}"]`))el.outerHTML=pic(CROPS.find(c=>c.id===id))}},true);
