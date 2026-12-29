/* The sums behind the drawing. Money comes from the plan; hours from jobs that were timed, spread by the amounts in the plan. */
const KEYS=['fw','rev','amt','pick','tend','plant','timed','grev'];
const money=n=>'$'+Math.round(n).toLocaleString('en-US'),cents=n=>'$'+(n<20?n.toFixed(2):Math.round(n)),hrs=n=>`${n<9.5?Math.max(.1,n).toFixed(1).replace(/\.0$/,''):Math.round(n).toLocaleString('en-US')} h`;
function group(rows,of){const m=new Map();for(const r of rows){const k=of(r);let g=m.get(k);if(!g)m.set(k,g={id:k,name:k,rows:[],...Object.fromEntries(KEYS.map(x=>[x,0]))});g.rows.push(r);KEYS.forEach((x,i)=>g[x]+=r[3+i])}
 for(const g of m.values())rate(g);return [...m.values()]}
function rate(g){g.h=g.pick+g.tend+g.plant;g.ph=g.rev/g.h;g.w10=g.fw/10;g.pb=g.w10?g.grev/g.w10:0;g.sure=g.timed/g.h;return g}
const sum=(l,k)=>l.reduce((n,x)=>n+x[k],0);
function pool(list,id,name){const g={id,name,of:list,rows:list.flatMap(x=>x.rows)};KEYS.forEach(k=>g[k]=sum(list,k));return rate(g)}
/* the steps of the picture: what is wide enough stands alone, the small ones stand together on their own side of the line */
function steps(by,at,line,least,within){
 let all=within?group(within.rows,within.by==='bed'?r=>r[2]:r=>r[0]):group(DATA.rows,by==='crops'?r=>r[0]:r=>r[1]);if(within&&within.by==='bed')for(const g of all)if(/^\d+$/.test(g.name))g.name='Bed '+g.name;const W=at==='hour'?'h':'w10',V=at==='hour'?'ph':'pb',$=at==='hour'?'rev':'grev';
 all=all.filter(g=>g[W]>0);const tot=sum(all,W),money$=sum(all,$);if(line==null)line=money$/tot;
 const big=all.filter(g=>g[W]/tot>=least),small=all.filter(g=>g[W]/tot<least),word=within?(within.by==='bed'?'Small Beds':'Smaller Crops'):by==='crops'?'Small Crops':'Small Gardens';
 const up=small.filter(g=>g[V]>=line),dn=small.filter(g=>g[V]<line);
 if(up.length>1)big.push(pool(up,'up',`${up.length} ${word}`));else big.push(...up);if(dn.length>1)big.push(pool(dn,'dn',`${dn.length} ${word}`));else big.push(...dn);
 big.sort((a,b)=>b[V]-a[V]);return {list:big,all,tot,money$,line,W,V,$}}
const share=x=>{const w=[[.05,'a twentieth'],[.1,'a tenth'],[.15,'a seventh'],[.2,'a fifth'],[.25,'a quarter'],[.333,'a third'],[.4,'two fifths'],[.5,'half'],[.6,'three fifths'],[.667,'two thirds'],[.75,'three quarters'],[.8,'four fifths'],[.9,'nine tenths']];return w.reduce((a,b)=>Math.abs(b[0]-x)<Math.abs(a[0]-x)?b:a)[1]};
const NUM=['No','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve'],count=n=>NUM[n]||String(n);
function answer(S,by,at,within){const low=S.all.filter(g=>g[S.V]<S.line),n=low.length,thing=within?(within.by==='bed'?'bed':'crop'):by==='crops'?'crop':'garden',one=n===1,hour=at==='hour';
 const where=!within?'':within.by==='bed'?` in ${within.name}`:' of these',its=within?'its':'your';
 if(!n&&within&&within.by!=='bed')return `All of these pay for their ${hour?'hours':'ground'}.`;
 if(!n)return `Every ${thing}${where} pays for its ${hour?'hours':'ground'}.`;
 if(n===S.all.length&&n>1)return `No ${thing}${where} pays for its ${hour?'hours':'ground'}.`;
 if(hour)return `${count(n)} ${thing}${one?'':'s'}${where} ${one?'takes':'take'} ${share(sum(low,'h')/S.tot)} of ${within?'the':'your'} hours and ${one?'doesn’t':'don’t'} pay for them.`;
 return `${count(n)} ${thing}${one?'':'s'}${where} ${one?'holds':'hold'} ${share(sum(low,'w10')/S.tot)} of ${within?'the':'your'} ground and ${one?'brings':'bring'} in ${share(sum(low,'grev')/S.money$)} of its money.`}
const GAVG=(()=>{const a=group(DATA.rows,()=>1)[0];return a.pb})();
function verdict(g,line,crop){const h=g.ph>=line,b=g.pb>=GAVG;if(!g.w10)return h?'Earns its hours. It has no bed feet to measure.':'Doesn’t earn its hours. It has no bed feet to measure.';
 return h&&b?'Earns its hours and its ground.':h?'Earns its hours, but little from its ground.':b?'Earns its ground, but not its hours.':'Earns neither its hours nor its ground.'+(crop?' Grow less of it first.':'')}
