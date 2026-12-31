/* node make-data.cjs <the app folder of tests/setup.sh's work folder> data.js
   Plan: the made-up farm's own, through the planner's engine. Everything SOLD is invented here, with a fixed seed. */
process.env.TZ='America/New_York';
const fs=require('fs'),app=process.argv[2],js=n=>require(app+'/js/'+n);
const E=js('engine.js'),L=js('library.js'),IO=js('planio.js'),F=js('forecast.js');
const raw=JSON.parse(fs.readFileSync(app+'/data/plan.json'));
const eng=E.create(raw.format?IO.unpack(raw):IO.split(raw).core,L),m=F.kept(eng,{year:2027,use:'commercial'});
let seed=11;const rnd=()=>((seed=seed*16807%2147483647)/2147483647)*2-1;
const TOM=['tomato','tomato_cherry','c_2815b391-dc0d-48f0-b73d-a66c0f8d0464'];
const NAME={lettuce_head:'Lettuce',basil:'Basil',zinnia:'Zinnias',kale:'Kale',dahlia:'Dahlias',cucumber:'Cucumbers',pepper:'Peppers',cilantro:'Cilantro',beet:'Beets',radish:'Radishes',raspberry:'Raspberries',carrot:'Carrots',parsley:'Parsley',potato:'Potatoes','c_69ec403b-135a-4991-93ac-e7cd4e62e077':'Snack cucumbers'};
const PIC={lettuce_head:'lettuce',pepper:'pepper','c_69ec403b-135a-4991-93ac-e7cd4e62e077':'snack'};
const LAST={tomato:.52,'c_cf622b05-3986-466c-b295-0f8d3c624229':.98,basil:.42,lettuce_head:.7,zinnia:.5,kale:.66,pepper:.36,beet:1.6,dahlia:1.24,cucumber:.96,cilantro:1.05,radish:.92,carrot:1.08,parsley:.94,'c_69ec403b-135a-4991-93ac-e7cd4e62e077':.9,raspberry:0,'c_96cf3f1d-f2a1-4aad-a8c8-638b8965b49b':0,shallot:0};
const at=(k)=>m.index(new Date(2027,k,1,12)),NOW=m.index(new Date(2027,6,8,12));
const src=m.rows.filter(r=>!TOM.includes(r.cropId));const tom=m.rows.filter(r=>TOM.includes(r.cropId));src.push({cropId:'tomato',name:'Tomatoes',value:Array.from(tom[0].value,(v,i)=>tom.reduce((a,r)=>a+r.value[i],0))});
const rows=src.map(r=>{const mo=[];for(let k=0;k<12;k++)mo.push(F.sum(r.value,at(k),(k==11?m.index(new Date(2027,11,31,12)):at(k+1)-1)));
 const f=r.cropId in LAST?LAST[r.cropId]:.95+rnd()*.11,plan=mo.map(Math.round),last=mo.map(v=>Math.round(v*f*(1+rnd()*.13)));
 const g=.93+rnd()*.05,sold=mo.map((v,k)=>k>6?0:k==6?F.sum(r.value,at(6),NOW-1)*g:v*g).map(Math.round),then=last.map((v,k)=>k>6?0:k==6?Math.round(v*7/31):v);
 const t=a=>a.reduce((x,y)=>x+y,0);return{id:r.cropId,name:NAME[r.cropId]||r.name,pic:PIC[r.cropId]||r.cropId,plan,last,sold,then,P:t(plan),L:t(last),S:t(sold),T:t(then)}}).sort((a,b)=>b.P-a.P);

const PIC2={'Pak Choi':'pakchoi','Mizuna':'mizuna',Cress:'cress',Chervil:'chervil',Amaranth:'amaranth',Shiso:'shiso',Shallot:'shallot',Celeriac:'celeriac',Nasturtium:'nasturtium',Yarrow:'yarrow',Freesia:''},NM={'Blackberry (perennial stand)':'Blackberries','Sunflower (single-stem)':'Sunflowers','Onion (bulb)':'Onions','Bush bean':'Bush beans','Pickling cucumber':'Pickling cucumbers','Asian eggplant':'Asian eggplants',Shallot:'Shallots',Leek:'Leeks',Scallion:'Scallions',Snapdragon:'Snapdragons'};
const K=['Marsh Table','Guest Kitchen','Harbor Caf\u00e9','Dune House','Ferry Landing'];
for(let i=rows.length-1;i>=0;i--)if(!rows[i].P)rows.splice(i,1);
for(const r of rows){if(r.name in PIC2)r.pic=PIC2[r.name];r.name=NM[r.name]||r.name;
 const w=[.42,.27,.17,.14,0].map(v=>Math.max(0,v+rnd()*.09)),u=[.44,.28,.05,.12,.1].map(v=>Math.max(0,v+rnd()*.06));if(r.L<1500){w[3]=0;u[3]=0}if(r.L<700){w[2]=0;u[2]=0;u[4]=0}w[4]=0;if(r.S<300)u[4]=0;
 const cut=(t,a)=>{const s=a.reduce((x,y)=>x+y,0),o=a.map(v=>Math.round(t*v/s));o[0]+=t-o.reduce((x,y)=>x+y,0);return o};const a=cut(r.L,w),b=cut(r.S,u);r.k=K.map((n,i)=>[n,a[i],b[i]]).filter(x=>x[1]||x[2]).sort((x,y)=>y[1]-x[1]||y[2]-x[2])}
rows.forEach(r=>delete r.pic);
const t=k=>rows.reduce((a,r)=>a+r[k],0),mm=k=>rows[0][k].map((_,i)=>rows.reduce((a,r)=>a+r[k][i],0));
const D={P:t('P'),L:t('L'),S:t('S'),T:t('T'),plan:mm('plan'),last:mm('last'),sold:mm('sold'),rows};
fs.writeFileSync(process.argv[3],'const D='+JSON.stringify(D)+';');
console.log(D.P,D.L,D.S,D.T,D.plan,D.last,D.sold);
for(const r of rows)console.log(r.name.padEnd(28),r.L,r.P,Math.round(100*(r.P/r.L-1))+'%',r.T,r.S);
