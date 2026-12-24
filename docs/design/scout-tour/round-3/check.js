// node check.js: holds the words to the rules, writes lines.csv, prints the minutes
const {WEEK,KEYS,MORE,BACK,words,say,secs}=require('./lines.js'),fs=require('fs');let bad=0;const no=m=>{bad++;console.log('NO ',m)},L=[];
const add=(id,when,t,o={},cue='')=>{L.push([id,when,t,cue,o.wait?'after the page is kept':'',o.figures?'spoken live':'recorded'])};
for(const p of WEEK){const w=(p.day?p.day+': ':'')+p.name;for(const l of p.lines){const o=l[5]||{},id=p.id+'.'+l[0];add(id,w,l[2],o,l[3]);if(l[3]&&!l[2].split(/\s+/).some(x=>x.replace(/[^\w’-]/g,'').startsWith(l[3])))no('cue '+id);if(o.phone)add(id+'.phone',w+', on the phone',o.phone,o);if(o.after)add(id+'.after',w+', once the page has answered',o.after,o);if(l[4])add(id+'.what','What’s that?',l[4],o)}if(p.why)add(p.id+'.what','What’s that?',p.why)}
for(const[g,k]of KEYS)for(const[id,t,o]of k){add('key.'+id,g+', first time',t,o);if(o&&o.nomic)add('key.'+id+'.nomic',g+', no microphone',o.nomic,o)}
for(const m of MORE)for(const l of m.lines)add(m.id+'.'+l[0],m.name,l[2],l[3]);
for(const[g,b]of BACK)for(const[id,w,t]of b)if(t)add('back.'+id,g+': '+w,t);
const seen={},said={};let q=0;for(const[id,,t]of L){if(seen[id])no('twice '+id);seen[id]=1;if(said[t])no('said twice: '+t);said[t]=1;if(words(t)>12)no(words(t)+' words '+id+': '+t);if(/[—–\d$;]/.test(t))no('not speakable '+id+': '+t);if(/\b(just|simply|easy|easily|nice|great|good job|perfect|awesome|please|click|tap|app|feature|data|interface)\b/i.test(t))no('word '+id+': '+t);if(/\?/.test(t.split(' ').slice(0,7).join(' ')))q++}
for(const p of WEEK)for(let i=1;i<p.lines.length;i++){const f=x=>p.lines[x][2].split(' ')[0];if(f(i)==f(i-1)&&f(i)!='I')no('two begin alike: '+p.id+' '+f(i))}
fs.writeFileSync('lines.csv','\ufeffid,when,line,light arrives on,waits,voice\n'+L.map(r=>r.map(x=>`"${String(x).replace(/"/g,'""')}"`).join(',')).join('\n')+'\n');
const old=fs.readFileSync('../round-2/lines.csv','utf8').trim().split('\n').slice(1).map(r=>r.match(/"((?:[^"]|"")*)"/g).map(x=>x.slice(1,-1)));
let T=0;for(const p of WEEK){const s=secs(p);T+=s;console.log(String(Math.round(s)).padStart(4)+' s',String(p.lines.length).padStart(2)+' lines',(p.day||'').padEnd(10),p.name)}
const tot=a=>a.reduce((n,t)=>n+words(t),0);
console.log('The week',(T/60).toFixed(2),'min. Lines',L.length,'words',tot(L.map(l=>l[2])),'opening with a question',q,'waiting',L.filter(l=>l[4]).length,'live',L.filter(l=>l[5]=='spoken live').length,'over ten words',L.filter(l=>words(l[2])>10).length);
console.log('Round 2: lines',old.length,'words',tot(old.map(l=>l[2])),'opening with a question',old.filter(l=>/\?/.test(l[2].split(' ').slice(0,7).join(' '))).length);
const R=require('../round-2/route.js');console.log('Round 2 length, same pace, laptop:',((R.ROUTE.reduce((n,c)=>n+c.stops.filter(s=>(s[5]||{}).only!='phone').reduce((m,s)=>m+say(s[1])+((s[5]||{}).look?2.5:4),0),0)+R.DEMOS.reduce((n,d)=>n+d.steps.reduce((m,s)=>m+say(s[3])+2.5,0),0))/60).toFixed(1),'min');
console.log(bad,'wrong');process.exit(bad?1:0);
