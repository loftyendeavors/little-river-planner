// node check.js: holds the rules the words must keep
const {ROUTE,wordsOf,secs,routeFor,PARTS,DEMOS}=require('./route.js');let bad=0,n=0;const say=m=>{bad++;console.log('NO  '+m)};
const ids=new Set();for(const c of ROUTE){if(Math.max(...['laptop','phone'].map(d=>c.stops.filter(s=>!(s[5]||{}).only||s[5].only==d).length))>(c.id=='first'?7:5))say(c.name+' has too many stops');if(c.id!='first'&&secs(c)>60)say(c.name+' takes '+secs(c)+' s');if(c.needs&&!PARTS[c.needs])say(c.needs);
 for(const s of c.stops){n++;const id=c.id+'.'+s[0];if(ids.has(id))say('twice '+id);ids.add(id);for(const t of[s[1],(s[5]||{}).quiet,(s[5]||{}).phone].filter(Boolean)){if(wordsOf(t)>=12)say(`${id}: ${wordsOf(t)} words: ${t}`);if(/[—–]/.test(t))say('dash in '+id)}}
 console.log(String(c.stops.length).padStart(2),String(secs(c)).padStart(3)+' s',c.name)}
const small=routeFor(Object.keys(PARTS));console.log(ROUTE.length,'chapters,',n,'stops,',Math.round(ROUTE.reduce((a,c)=>a+secs(c),0)/60),'minutes. Every part off:',small.length,'chapters,',small.reduce((a,c)=>a+c.stops.length,0),'stops');
const four=routeFor(['climate','water']);console.log('No houses or water:',four.length,'chapters,',four.reduce((a,c)=>a+c.stops.length,0),'stops');
console.log('Laptop',routeFor([],'laptop').reduce((a,c)=>a+c.stops.length,0),'phone',routeFor([],'phone').reduce((a,c)=>a+c.stops.length,0));
for(const d of DEMOS){if(d.needs&&!PARTS[d.needs])say(d.needs);if(d.steps.length<6||d.steps.length>11)say(d.name+' steps');if(!/undo/i.test(d.steps.at(-1)[1])&&!d.steps.at(-1)[1].includes('undo'))say(d.name+' ends without a way back');for(const x of d.steps){if(x.length!=5||!['press','look'].includes(x[2]))say(d.id+' '+x[1]);if(wordsOf(x[3])>=12)say(d.id+': '+x[3])}console.log(d.steps.length,'steps,',Math.round(d.steps.reduce((n,x)=>n+wordsOf(x[3])/2.6+2.2,0))+' s',d.name)}
for(const s of ROUTE[0].stops)if(!(ROUTE[0].thing[s[0]]>=0))say('thing '+s[0]);process.exit(bad?1:0);
