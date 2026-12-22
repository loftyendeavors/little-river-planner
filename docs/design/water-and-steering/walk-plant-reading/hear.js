/* What Scout hears, turned into the same answers a thumb gives. Only the words that fit the question on the page count.
   Anything unclear is asked again. It never guesses. */
const HEAR=(()=>{
 const W={spindly:-2,lean:-1,balanced:0,lush:1,bullish:2};
 const LIKE={spindly:'spindly spindley spindle spindles spinly spin lee',lean:'lean leen lien leaning leaned',balanced:'balanced balance balances',lush:'lush lash lushed',bullish:'bullish bulish bull ish boolish bullishly'};
 const SIGN={curl:['curl','curled','curling','curly','kirled'],pale:['pale','pail','big flowers','large flowers','big flower'],shoot:['sucker','suckers','shoots'],small:['small','weak','little flowers','tiny'],pale2:['pale','pail','new leaves','light leaves']};
 const N={six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,'for teen':14,'fort een':14,ate:8,tin:10};
 const CROP={full:['full size','fullsize','full sized','big tomatoes','beefsteaks','slicers'],cherry:['cherry','cherries','cherry tomatoes','grape'],cuke:['cucumber','cucumbers','cukes','cuke'],pepper:['pepper','peppers']};
 /* What can be seen on a walk. Longest phrases are tried first, and a phrase is used once. */
 const PW={thrips:['thrips','thrip','trips'],aphids:['aphids','aphid','green fly','greenfly'],mites:['spider mites','spider mite','mites','mite','webbing'],broadMites:['broad mites','broad mite','cyclamen mites'],russetMites:['russet mites','russet mite','russeting','bronzed stems'],whitefly:['whitefly','whiteflies','white fly','white flies'],caterpillars:['caterpillars','caterpillar','hornworms','hornworm','loopers','looper','fruitworms','fruitworm'],leafminers:['leaf miners','leafminers','leaf miner','leafminer','miner trails'],fungusGnats:['fungus gnats','fungus gnat','gnats'],
  septoria:['septoria leaf spot','septoria spots','septoria'],bacterial:['bacterial spot or speck','bacterial spots','bacterial','bacteria'],bactSpeck:['bacterial speck','black specks','specks','speck'],bactSpot:['bacterial spot','pepper leaf spot','raised scabs','scabby spots','scabs'],earlyBlight:['early blight','target spots','target spot','target rings'],lateBlight:['late blight'],angularLeafSpot:['angular leaf spot','angular spots'],
  leafMold:['leaf mold','leaf mould','leafmold'],powderyMildew:['powdery mildew','powdery','white powder'],downyMildew:['downy mildew','downy'],mildew:['mildew'],yellowLower:['yellow lower leaves','yellowing lower leaves','lower leaves yellow','lower leaves yellowing','yellow bottom leaves','yellow leaves','yellowing leaves'],paleTop:['pale new leaves','pale top leaves','pale tops','yellow tops','yellow top'],
  tswv:['spotted wilt','bronze spots','bronzing','bronze','virus','ring spots','ringspots'],edema:['blisters','blister','edema'],leafRoll:['leaf roll','leaves rolling','rolling leaves'],cracking:['split fruit','splits','split','cracking','cracks','cracked','crack'],blossomEndRot:['blossom end rot','end rot','bottom rot','blossom end'],
  grayMold:['gray mold on the stems','gray mold on the stem','grey mold on the stem','gray mold canker','stem canker','botrytis on the stem','stem botrytis'],grayMoldFruit:['gray mold on the fruit','grey mold on the fruit','gray mold on fruit','gray mold on the cucumbers','gray mold on the cukes','botrytis on the fruit','moldy fruit','fruit rot'],graymold:['gray mold','grey mold','gray mould','grey mould','botrytis'],ghostSpot:['ghost spots','ghost spot','ghost rings','ghosting','white rings'],
  wilt:['wilting plants','wilting plant','plants wilting','plant wilting','wilted plants','wilted plant','plant collapsing','collapsed plant'],catface:['catfacing','catface','cat face'],blotchy:['blotchy ripening','blotchy','uneven ripening','yellow shoulders','green shoulders'],sunscald:['sunscald','sun scald','sunscalded','sunburn','sunburnt','sunburned'],zipper:['zipper scars','zipper scar','zippering','zipper'],puffy:['puffy fruit','puffiness','puffy','hollow fruit'],aerialRoots:['roots on the stems','roots on stems','aerial roots','stem roots'],flowerDrop:['flowers dropping','dropping flowers','flower drop','blossom drop','flowers falling'],
  bacterialCanker:['bacterial canker','one sided wilt','wilting on one side'],pith:['pith necrosis','hollow stems','hollow stem','dark pith'],rootRot:['root rot','brown roots','rotting roots'],gummyStem:['gummy stem blight','gummy stem'],
  nDef:['low nitrogen','nitrogen deficiency','nitrogen','pale all over','light green all over'],pDef:['low phosphorus','phosphorus deficiency','phosphorus','purple underneath','purple leaves','purpling'],kDef:['low potassium','potassium deficiency','potassium','low potash','potash','scorched edges','scorched leaf edges','leaf scorch','burnt edges','burned edges','marginal burn'],
  mgName:['low magnesium','magnesium deficiency','magnesium'],interveinal:['yellow between the veins','yellowing between the veins','between the veins','interveinal chlorosis','interveinal'],feDef:['low iron','iron deficiency','iron','green net'],bDef:['low boron','boron deficiency','boron','dying tip','dead tip','tip dieback','brittle stems'],caDef:['low calcium','calcium deficiency','calcium','tip burn','tipburn','burnt new leaves','burned new leaves','hooked leaves'],sDef:['low sulfur','sulfur deficiency','sulfur','sulphur','whole plant pale'],mnDef:['low manganese','manganese deficiency','manganese'],
  crooked:['crooked cucumbers','crooked','curved cucumbers','pinched ends','pinched','crooks'],fruitYellow:['young cucumbers yellowing','young cucumbers turning yellow','small cucumbers yellowing','baby cucumbers yellowing','young cukes yellowing','fruit yellowing','aborting']};
 /* A name that fits more than one thing on the house's list is asked about, never picked. */
 const AMB={mildew:i=>/Mildew$/.test(i),graymold:i=>i==='grayMold'||i==='grayMoldFruit',interveinal:i=>i==='yellowLower'||i==='feDef'};
 const ALIAS={bacterial:['bactSpot'],mgName:['yellowLower']};
 /* Short answers to "which one?", heard only while that question is open. */
 const PEND={yellowLower:['the older leaves','older leaves','old leaves','the lower leaves','lower leaves','bottom leaves','the bottom','older','old ones'],feDef:['the newest leaves','the newest','newest leaves','new leaves','the new ones','young leaves','the top','newest','new ones'],grayMold:['on the stems','on the stem','the stems','stems','stem','canker'],grayMoldFruit:['on the fruit','the fruit','fruits','fruit']};
 const LVL={low:['lower leaves','bottom leaves','low on the plant','lower part','down low','bottom of the plant','at the bottom'],mid:['middle of the plant','halfway up the plant','middle leaves','mid canopy'],top:['top leaves','top of the plant','up top','at the top','high up','new growth','in the heads']};
 const NUMW={one:1,won:1,two:2,to:2,too:2,three:3,tree:3,four:4,for:4,1:1,2:2,3:3,4:4};
 const SPOT={door:['by the door','the door','door','front','entrance','near end'],middle:['in the middle','middle','center','centre','halfway'],back:['at the back','the back','back','far end','rear','end wall']};
 const MUCH={few:['just a few','a few plants','a few','few','one plant','a plant','two plants','a couple','couple','a little','light','one or two'],patches:['in patches','patches','patchy','a patch','several'],widespread:['most of the house','most of them','most','everywhere','all over','lots','loads','heavy','bad','widespread','the whole house']};
 const clean=t=>' '+String(t).toLowerCase().replace(/[’']/g,'').replace(/([a-z])-([a-z])/g,'$1 $2').replace(/[^a-z0-9. ]+/g,' ').replace(/\.(?!\d)/g,' ').replace(/\s+/g,' ').trim()+' ';
 const has=(t,w)=>t.includes(' '+w+' ');
 const spelled=(k)=>k==='bullish'?['bullish','bulish','bull ish','boolish','bullishly']:k==='spindly'?['spindly','spindley','spindle','spindles','spinly','spin lee']:LIKE[k].split(' ');
 const words=t=>Object.keys(W).filter(k=>spelled(k).some(w=>has(t,w)));
 const NOT=/ (not|isnt|arent|dont|wasnt|never|hardly|used to|last week|last monday|if|should be|want|less|more) /;
 const number=t=>{t=t.replace(/ (six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen) point (one|two|three|four|five|six|seven|eight|nine) /g,(m,a,b)=>' '+N[a]+'.'+({one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9})[b]+' ');const u=t.replace(/ (mm|millimet(er|re)s?|and) /g,m=>m.includes('and')?' and ':' ').replace(/ point five /g,' and a half ');let v=null,c=0;const d=u.match(/ (\d{1,2}(?:\.\d)?) /g)||[];d.forEach(x=>{v=+x;c++});Object.keys(N).forEach(k=>{if(has(u,k)){v=N[k];c++}});if(c!==1)return null;if(/ (and a half|half) /.test(u))v+=.5;return v>=4&&v<=20?v:null};
 /** q: {t:'look'|'sign'|'mm'|'review'|'wait', k, dir, last}. Returns {do, ...}. */
 function read(text,q,house){
  const t=clean(text),bare=t.trim().replace(/^(hey |ok |okay )?scout /,'').replace(/^(uh |um |well |yeah |so )+/,''),is=r=>r.test(bare);
  if(!bare)return{do:'again'};
  if(is(/^(stop|stop listening|thats all|im done|quit|end)$/))return{do:'stop'};
  if(is(/^(repeat|say that again|again|what|pardon|come again)$/))return{do:'repeat'};
  if(is(/^(back|the back|at the back)$/)&&q.t==='where')return{do:'place',spots:['back']};
  if(is(/^(back|go back|previous|scratch that|take that out)$/))return{do:'back'};
  if(is(/^(wait|hold on|one second|one sec|hang on|give me a (second|minute|sec))$/))return{do:'hold'};
  if(q.pend&&q.pend.length){const P=phrases(t,PEND,Object.keys(PEND).filter(k=>q.pend.includes(k)));if(P.out.length===1)return{do:'problem',ids:P.out,...place(P.rest,q,t)}}
  if(q.t==='cam'){if(is(/^(take it|take one|take a photo|take a picture|take the photo|photo|picture|snap|snap it|now|got it|shoot|click)$/))return{do:'shot'};if(is(/^(thats enough|enough|done|thats it|next|send|send it|no more|thats all|thats two|good)$/))return{do:'camdone'};return{do:'again'}}
  if(q.t==='guess'){const ids=q.ids||[];if(is(/^(take it|photo|take a photo|take a picture|check a fruit|check the fruit|snap|photo of the fruit|the fruit)$/))return{do:'shot'};
   if(is(/^(keep it unknown|unknown|keep it|not sure|im not sure|i dont know|dont know|leave it|none of those|none of them|neither|skip|cant tell)$/))return{do:'keep'};
   if(is(/^(thats it|yes|yep|yeah|right|correct|confirm|thats right|sounds right|agreed)$/)&&q.top)return{do:'confirm',id:q.top};
   if(is(/^(its )?(speck|bacterial speck)$/)&&ids.includes('bactSpeck'))return{do:'confirm',id:'bactSpeck'};if(is(/^(its )?(spot|bacterial spot)$/)&&ids.includes('bactSpot'))return{do:'confirm',id:'bactSpot'};
   const p=phrases(t,PW,Object.keys(PW)).out.map(k=>ids.includes(k)?k:(ALIAS[k]||[]).find(a=>ids.includes(a))||k).filter(k=>ids.includes(k));return p.length===1?{do:'confirm',id:p[0]}:{do:'again'}}
  if(['new','look','mid','open'].includes(q.t)&&is(/^(whats this|what is this|whats that|what is that|what is it|whats it|i dont know what (this|it) is|not sure what (this|it) is|no idea what (this|it) is|photo for scout|ask scout|something else|something weird|unknown)$/))return{do:'askscout'};
  const ask=is(/^(whats|what is|what does|describe|how does|tell me|what are)/);
  if(is(/^(take a |a )?(photo|picture|snap( it)?|take (a )?photo|take one)$/))return{do:'photo'};
  if(q.t==='mid'){if(/ (spotted wilt) /.test(t)){}else{const m=/ (still limp|not back|didnt recover|didnt come back|stayed limp|still down|collapsed|limp) /.test(t)?'limp':/ (flag|flagged|flagging|droop|drooped|drooping|sag|sagged|back by evening|came back|recovered|wilted at|wilting at|wilted|a bit soft) /.test(t)?'flagged':/ (firm|fine|held up|held|stood up|no wilt|no wilting|good|strong|perfect) /.test(t)?'firm':null;if(m)return{do:'mid',v:m}}}
  if(q.t==='open'){const m=/ (gone|clean|cleared|clear|none left|none|disappeared) /.test(t)?'gone':/ (worse|spread|spreading|more) /.test(t)?'worse':/ (better|less|improving|improved|smaller|drying up) /.test(t)?'better':/ (same|no change|still there|about the same|unchanged) /.test(t)?'same':null;if(m)return{do:'open',v:m}}
  if(ask){const p=phrases(t,PW,Object.keys(PW).filter(k=>(q.ids||[]).includes(k))).out;if(p.length===1)return{do:'tellp',id:p[0]}}
  if(q.t==='new'&&is(/^(no|nope|none|nothing|nothing new|nothing else|no more|thats it|thats all for here|all good|all clear|clean|no thanks|thats everything|done|next)$/))return{do:'nonew'};
  if(q.t==='where'){const p=problem(t,q);if(p)return p;const o=place(t,q);if(o.beds||o.spots||o.much||o.lvl||o.lab)return{do:'place',...o}}
  if(q.t==='much'){const p=problem(t,q);if(p)return p;const o=place(t,q);if(o.much||o.lvl||o.lab)return{do:'place',much:o.much,lvl:o.lvl,lab:o.lab};}
  if(['new','where','much','look','sign','mm','mid','open','review'].includes(q.t)){const p=problem(t,q);if(p&&!(q.t==='sign'&&signs(t,q.dir).length)&&!(q.t==='look'&&words(t).length))return p}
  if(['new','where','much','mid','open','cam','guess'].includes(q.t))return{do:'again'};
  const w=words(t);
  if(ask&&w.length===1)return{do:'tell',v:W[w[0]]};
  if(is(/^(not sure|im not sure|i dont know|dunno|no idea|hard to say|cant tell)$/))return{do:'unsure'};
  if(NOT.test(t))return{do:'again',why:'not'};
  // both crops at once, or a crop by name
  if(is(/^(both|all|everythings?|they(re| are)( both| all)?)( are| is| look| looks)? /)&&w.length===1&&q.t==='look')return{do:'set',all:W[w[0]]};
  const crops=Object.keys(CROP).filter(k=>CROP[k].some(c=>has(t,c))&&house.includes(k));
  if(crops.length>1&&w.length===1&&(q.t==='look'||q.t==='review'))return{do:'set',by:Object.fromEntries(crops.map(k=>[k,W[w[0]]]))};
  if(crops.length&&w.length===crops.length&&q.t!=='wait'){
   const seen=[];[...crops.map(k=>[Math.min(...CROP[k].map(c=>{const i=t.indexOf(' '+c+' ');return i<0?1e9:i})),'c',k]),...w.map(k=>[Math.min(...spelled(k).map(c=>{const i=t.indexOf(' '+c+' ');return i<0?1e9:i})),'w',k])].sort((a,b)=>a[0]-b[0]).forEach(x=>seen.push(x));
   const ok=seen.every((x,i)=>x[1]===(i%2?'w':'c'));if(ok)return{do:'set',by:Object.fromEntries(crops.map((k,i)=>[seen[i*2][2],W[seen[i*2+1][2]]]))};
   return{do:'again',why:'mixed'}}
  const fix=is(/^(no|nope|actually|make that|change that|change it|sorry|i said|i meant)\b/);
  if(fix&&q.last){const r=val(t,q.last);if(r!=null)return{do:'fix',v:r}; if(bare.split(' ').length>1||!(q.t==='sign'||q.t==='review'))return{do:'again',why:'fix'}}
  if(q.t==='review'){if(is(/^(save|save it|yes|yep|yes save it|yes save|thats right|correct|save house [ab])$/))return{do:'save'};return{do:'again'}}
  if(q.t==='wait'){const h=named(t);if(is(/^(undo|undo that|undo it|change (it|that|house [ab]))$/))return{do:'undo'};if(h||is(/^(next house|next|ready|im here|go|start)$/))return{do:'house',house:h||q.next,...(/ (both|all) /.test(t)&&w.length===1?{all:W[w[0]]}:{})};return{do:'none'}}
  if(q.t==='look'){if(w.length>1)return{do:'which',v:w.map(k=>W[k])};if(w.length===1)return{do:'set',v:W[w[0]],signs:signs(t,W[w[0]])};return is(/^(skip|skip it|skip this one)$/)?{do:'again',why:'noskip'}:{do:'again'}}
  if(q.t==='sign'){const g=signs(t,q.dir);if(is(/^(no|none|none of (these|them|those)|nothing|nope|neither|no signs)$/))return{do:'signs',v:[]};return g.length?{do:'signs',v:g}:{do:'again'}}
  if(q.t==='mm'){if(is(/^(skip|skip it|skip the stems?|skip this week)$/))return{do:'skip'};const v=number(t);return v==null?{do:'again'}:{do:'set',v}}
  return{do:'again'}}
 const phrases=(t,map,keys)=>{let u=t;const out=[];keys.map(k=>map[k].map(p=>[p,k])).flat().sort((a,b)=>b[0].length-a[0].length).forEach(([p,k])=>{if(u.includes(' '+p+' ')){u=u.replace(' '+p+' ',' # ');if(!out.includes(k))out.push(k)}});return{out,rest:u}};
 /** A problem named in one breath: what, which beds, where in the bed, how much. Missing parts are asked for. */
 function problem(t,q){const ids=q.ids||[];const p=phrases(t,PW,Object.keys(PW));const out=p.out.map(k=>ids.includes(k)||AMB[k]?k:(ALIAS[k]||[]).find(a=>ids.includes(a))||k);
  if(out.some(k=>!AMB[k]&&!ids.includes(k)))return out.some(k=>ids.includes(k))?{do:'again',why:'mixed'}:null;const found=out.filter(k=>ids.includes(k));
  for(const a of Object.keys(AMB))if(out.includes(a)&&!found.some(AMB[a])){const m=ids.filter(AMB[a]);if(m.length>1)return{do:'which',ids:m,...place(p.rest,q,t)};if(m.length===1)found.push(m[0])}
  if(!found.length)return null;return{do:'problem',ids:found,...place(p.rest,q,t)}}
 const LAB=/ (tissue sample|tissue test|took a sample|take a sample|sample taken|sample sent|send a sample|lab sample|lab test)( taken| sent)? /;
 function place(t,q,whole){const o={};const B=[];if(LAB.test(t)){o.lab=1;t=t.replace(LAB,' ')}const lv=phrases(t,LVL,['low','mid','top']);if(lv.out.length===1)o.lvl=lv.out[0];t=lv.rest;const m=t.match(/ beds? ((?:(?:one|won|two|to|too|three|tree|four|for|[1-4])(?: and | or | |, )?)+)/);if(m)m[1].split(/ and | or | |, /).forEach(w=>{if(NUMW[w]&&!B.includes(NUMW[w]))B.push(NUMW[w])});
  const cropBed=q.cropBeds||{};if(!B.length)for(const [k,beds] of Object.entries(cropBed))if(CROP[k].some(c=>has(whole||t,c))&&beds.length===1)B.push(beds[0]);
  if(/ (everywhere|all over|the whole house) /.test(t)){o.beds=q.allBeds||[];o.spots=['door','middle','back'];o.much='widespread';return o}
  if(B.length)o.beds=B.filter(b=>(q.allBeds||[1,2,3,4]).includes(b));const sp=phrases(t,SPOT,['door','middle','back']).out;if(sp.length)o.spots=sp;const mu=phrases(t,MUCH,['widespread','patches','few']).out;if(mu.length===1)o.much=mu[0];return o}
 const named=t=>has(t,'house a')?'A':/ house (b|be|bee) /.test(t)?'B':null;
 const signs=(t,dir)=>(dir>0?['curl','pale','shoot']:dir<0?['small','pale2']:[]).filter(k=>SIGN[k].some(s=>has(t,s)));
 const val=(t,l)=>{if(l.t==='look'){const w=words(t);return w.length===1?W[w[0]]:null}if(l.t==='mm')return number(t);if(l.t==='sign'){const g=signs(t,l.dir);return g.length?g:null}return null};
 /** The recogniser gives its best few guesses. The first one that fits the question is used. */
 function best(list,q,house){const L=(Array.isArray(list)?list:[list]).filter(Boolean),R=L.map(x=>[x,read(x,q,house)]);const g=R.find(([,r])=>r.do!=='again'&&r.do!=='none');return g?{...g[1],heard:g[0]}:{...(R[0]?R[0][1]:{do:'again'}),heard:L[0]||''}}
 return{read,best,number,PW}})();
if(typeof module==='object')module.exports=HEAR;
