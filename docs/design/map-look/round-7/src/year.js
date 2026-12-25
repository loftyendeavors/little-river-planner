// A bed's year, worked out from what is planted in it: what stands, what follows, and where the ground stands open. After a last pick a bed turns over for eight days, the planner's own rule; a gap under three weeks is that turning over, not open ground.
const TURN=8,Y0=101,FROST1=304,fieldOf=g=>!HOUSE.includes(g),OPC=new Map(),openOf=id=>{let O=OPC.get(id);if(O)return O;const b=BY[id];O=[];if(b&&b.g<17){const stand=p=>/berry$/i.test(p.c);let t=b.g==15?95:fieldOf(b.g)?Y0:0;const put=(x,y)=>y-x>=20&&O.push([x,y]);INB(id).forEach(p=>{put(t,p.a-1);t=stand(p)?999:Math.max(t,p.e+TURN)});put(t,364)}OPC.set(id,O);return O};
// open ground counts where at least four of his crops could still go in and be picked (FITOPEN, plan.cjs; a stretch that came about here is asked on the page and sent along)
const ROOMS={...FITOPEN},room=(id,o)=>(ROOMS[id+':'+o[0]+':'+o[1]]||0)>=4,roomy=id=>openOf(id).filter(o=>room(id,o));
// the steps of a bed's year, in order: crops that share the bed are one step; open ground is one where something could still grow, in a field until the first frost
const STC=new Map(),stepsOf=id=>{let S=STC.get(id);if(S)return S;S=[];INB(id).forEach(p=>{const l=S[S.length-1];if(l&&p.a<l.e){l.p.push(p);l.e=Math.max(l.e,p.e);l.h=Math.min(l.h,p.h)}else S.push({a:p.a,h:p.h,e:p.e,p:[p]})});roomy(id).forEach(o=>S.push({open:1,a:o[0],e:fieldOf(BY[id].g)?Math.min(o[1],FROST1):o[1],n:ROOMS[id+':'+o[0]+':'+o[1]]}));S.sort((a,b)=>a.a-b.a);STC.set(id,S);return S};
// what stands in a bed on a day, and what comes after it
const nowOf=(id,D)=>stepsOf(id).find(s=>s.a<=D&&s.e>=D)||null,thenOf=(id,D)=>{const n=nowOf(id,D);return stepsOf(id).find(s=>s!==n&&s.a>(n?n.e:D))||null};
// the fullest day of the plan: most feet planted; among equal days the one with most beds being picked
const peakOf=()=>{let best=[-1,-1,0];const B=BED.filter(b=>b.g<17);for(let d=0;d<365;d++){let f=0,k=0;B.forEach(b=>{const P=plantsAt(b.id,d);if(P.length){f+=b.fl;if(P.some(p=>p.h<=d))k++}});if(f>best[0]||f==best[0]&&k>best[1])best=[f,k,d]}return best[2]};
FRESH.push(()=>{OPC.clear();STC.clear()});
