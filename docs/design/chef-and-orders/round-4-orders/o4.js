WORDS.length=0;WORDS.push('Today','Plan','Nursery','Houses & Fields','Harvest','Crops');
IC.x4=IC.x;
const PHD='../../all-together/kit/ph/',C={let:['Lettuce','salanova',2.75,'heads','head'],bas:['Basil','doron',12,'lb'],kal:['Kale','../../../chef-and-orders/round-2/ph/chameleon',3,'bunches','bunch'],fen:['Fennel','fennel',3.25,'heads','head'],car:['Carrots','sunrise',3.75,'lb'],tom:['Tomatoes','kardinata',4,'lb'],che:['Cherry tomatoes','sparky',6,'lb'],cuc:['Cucumbers','deltastar',2.25,'lb'],gra:['Grape tomatoes','grapeburst',6,'lb'],pep:['Peppers','oranos',4.75,'lb']};
const P=(k,s=44,r=12)=>`<img class="im" src="${PHD+C[k][1]}.webp" width="${s}" height="${s}" style="border-radius:${r}px">`;
const un=(k,n)=>n==1&&C[k][4]||C[k][3],m2=n=>'$'+(Math.round(n*100)/100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g,','),low=k=>C[k][0].toLowerCase(),sum=a=>a.reduce((x,y)=>x+y,0);
// every order the boards share: [crop, amount]; every sum comes from these and the prices in C
const OD={wo15:[['let',96],['bas',2],['fen',16],['car',20],['tom',40],['cuc',30]],pg15:[['let',48],['bas',1],['kal',10],['che',6],['cuc',20]],gk15:[['let',20],['kal',3],['che',2]],wo17:[['let',48],['tom',20],['gra',12],['cuc',25]],pg17:[['let',24],['cuc',15],['tom',20],['pep',8],['car',6]],gk17:[['cuc',8],['let',6],['che',2]]};
const val=o=>sum(o.map(([k,n])=>C[k][2]*n));
const am=(n,u='',c='')=>`<span class="am ${c}">${n}${u?`<i>${u}</i>`:''}</span>`;
const nm=(b,s,c='')=>`<div class="n g1"><b>${b}</b>${s?`<small class="${c}">${s}</small>`:''}</div>`;
const tk=(s=22)=>`<svg width="${s}" height="${s}" viewBox="0 0 22 22" style="flex:none;display:block"><circle cx="11" cy="11" r="11" fill="#1f6b41"/><path d="m6.300 11.400 3.200 3.200 6.200-6.800" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const chev=ico('r',20,'#52645a',2.2),ar=(w=26,c='#4f9068')=>arrow(w,c).replace('2.600','2');
const head=(on,day,b={},right=[])=>`<div class="vw"><span class="day">${day}</span>${['Harvest sheet','Orders','Inventory','Invoices','Forecast'].map(x=>`<span class="${x==on?'on':''}">${x}${b[x]&&x!=on?`<em>${b[x]}</em>`:''}</span>`).join('')}<span class="g1"></span>${right.map(x=>`<span>${x}</span>`).join('')}</div>`;
const lapt=(h,cols,b)=>`<div class="stage" style="width:1707px"><div class="fr" style="width:1707px;height:842px">${bar2({on:'Harvest'})}${h}<div class="bod" style="grid-template-columns:${cols}">${b}</div></div></div>`;
const h9=(t,s,b,st='')=>`<div style="${st}"><div class="h9">${t}${s?`<small>${s}</small>`:''}</div>${b}</div>`;
const phone=(inner,keys,t)=>pho(inner,keys?PK4(keys):'',{on:'Harvest',t}),PK4=b=>`<div class="pk">${b}</div>`;
const K4=(t,g)=>`<span class="k ${g?'g':''}">${t}</span>`;
const nts=a=>`<div class="n4">${a.map((x,i)=>`<p><i>${i+1}</i><span>${x}</span></p>`).join('')}</div>`;
const drawBoard=(t,l,n,now,ph,notes,states,phones,eg,ask='')=>{const H=now(0);document.body.innerHTML=`<div class="sheet"><h1>${t}</h1><p class="lead">${l}</p><div class="b4">${h9('Before','December 23',`<img class="bef" src="before/${n}-laptop.webp" width="1049" style="border-radius:12px">`)}${h9('Now','',`<div class="half">${H}</div>`)}</div><div class="b4">${h9('Now, at the size of your laptop','',now(1))}${h9('On the phone','',ph)}</div>${nts(notes)}<div class="b4">${states}</div><div class="b4 p5">${h9('Before','',`<img src="before/${n}-phone.webp" width="396" style="display:block;margin-top:-3px">`)}${phones}</div>${ask}<p class="eg">${eg}</p></div>`;placeMarks()};
