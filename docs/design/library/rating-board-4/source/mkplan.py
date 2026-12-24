"""His plan, as the phone layout read it on Dec 22 and the Timeline drawing on Dec 23, put back into the planner's own plan format so the running app can draw it. -> /tmp/mapw/his.zip"""
import json,hashlib,zipfile,datetime,io,collections
from PIL import Image
D=json.load(open('/tmp/mapw/his.json'));KIT='/home/claude/shared/kit/ph/'
made=json.load(open('/tmp/lrf-work/backup/plan.json'))
OX,OY=999.6,110.6;K=.7441   # picture px = (map px - O) * K
day=lambda n:(datetime.date(2027,1,1)+datetime.timedelta(int(n))).isoformat()
CROPS={0:'raspberry',1:'blackberry',2:'tomato',3:'pepper',4:'eggplant_asian',5:'potato',6:'carrot',7:'fennel',8:'cucumber',9:'turnip',10:'cabbage',11:'kale',12:'bean_bush',13:'onion',14:'c_grape',15:'tomato_cherry',16:'lettuce_head',17:'basil',18:'c_deter',19:'zinnia',20:'dahlia',21:'cosmos',22:'parsley',23:'radish',24:'c_bok',25:'kohlrabi',26:'c_marigold',27:'c_yarrow',28:'c_bachelor',29:'c_straw',30:'c_daucus',31:'c_susan',32:'sunflower',45:'pea',46:'c_aji'}
NAME={14:'Grape tomato',15:'Cherry tomato',18:'Tomato, determinate',12:'Bush bean',46:'Seasoning Pepper',32:'Sunflower, branching',28:'Bachelor’s Button'}
FAM={'c_grape':'Solanaceae','c_deter':'Solanaceae','c_bok':'Brassica','c_aji':'Solanaceae'}
PH={'Adirondack Blue':'adirondack','Amai':'amai','Amalfi':'amalfi','Sunorange F1':'sunorange','GrapeBurst F1':'grapeburst','Quirk':'quirk','AmaRosa':'amarosa','Anne':'anne','Attracta':'attracta','Banana':'banana','Black Angel':'blackangel','Blushella':'blushella','Bristol F1':'bristol','Bucanero F1':'bucanero','Caraflex':'caraflex','Chameleon':'chameleon','Contessa':'contessa','Cornito Rosso':'cornito','Double Click Mix':'cosmos','Darkstar':'darkstar','Dawson':'dawson','Deco Jaune':'deco','Deltastar F1':'deltastar','Donato':'donato','Doron Prospera':'doron','Dragon':'fennel',"Dragon's Tongue":'dragon','Evening Star':'evening','French Breakfast':'french','Mini Napa #2':'frappe','Gatsbi':'gatsbi','Gold Fever':'goldfever','Gold Star':'goldstar','GrapeBurst':'grapeburst','Hakurei':'hakurei','Honey Bee':'honeybee','HoneyCrisp F1':'honeycrisp','Honeysnax':'honeysnax','Hot Streak':'hotstreak','Joan J':'joan','Kardinata':'kardinata','Katrina':'katrina','Purple Kisses':'kisses','KN-Bravo':'knbravo','Terek':'kohlrabi','Laica':'laica','Coco Mix':'marigoldf','Marmango':'marmango','Mellow Star':'mellow','Mocha':'mocha','Glow Stix Moonrise Mix':'moonrise','Nabai Spring':'nabai','Oranos F1':'oranos','Ouachita':'ouachita','Pink Button':'pinkbutton','Pinto':'pinto','Polka':'polka','Sweet-Ark Ponca':'ponca','Prairie Sun':'prairie','Prime-Ark Freedom':'primeark','Purple Heart':'purpleheart','Queen Bee':'queenbee','Red Button':'redbutton','Tall Dark Sahara':'sahara','Samurai 252':'samurai','Cuisse de Poulet Shallot':'shallot','Super Sugar Snap':'snap','Cucumber Snack F1':'snack','Orange Sparky XSL F1':'sparky','Monstrosum Tall Mix':'strawflower','Always Sunny Gold':'sunny','Sunorange':'sunorange','Sunpeach':'sunpeach','Glow Stix Sunrise Mix':'sunrise','Sweet Success F1':'sweet','Red Long of Tropea':'tropea','Wega':'wega','White Button':'whitebutton','Noblessa':'yarrow','Flowerburst Red Shades':'yarrowred','Birthday Party Mix':'zinnia','Aji Dulce 1':'aji','Turkish Delight':'eggplant','Rosé':'rose','Expertise Salanova':'salanova','Renee Prospera':'renee','Affirmed':'affirmed'}
files={}
FT={'radish','carrot','turnip','potato','bean_bush','pea','raspberry','blackberry'}
def put(b):h=hashlib.sha256(b).hexdigest();files[h]=b;return h
plan={k:v for k,v in made.items() if k not in('gardens','beds','plantings','varieties','crops','customers','cropUnits','salesMix','containers','liveTrayPlans')}
plan.update(customers=[],salesMix={},liveTrayPlans=[],containers=made['containers'],cropUnits={})
im=Image.open('/tmp/mapw/base2.png');b=io.BytesIO();im.resize((3540,2100),Image.LANCZOS).save(b,'JPEG',quality=90);sha=put(b.getvalue())
plan['map']={'ftPerPx':round(20/56.5,4),'imgW':1180,'imgH':700,'towerShape':'circle','towerGap':0,'imageFile':{'name':'farm-map.jpg','mime':'image/jpeg','sha256':sha}}
S=plan['settings'];S.update(farm='Little River',frostLast='05-01',frostFirst='11-01',firstCoolField='04-12',firstWarmField='05-01',lastOutdoorField='10-01',turnover=7);S.pop('cropTypeList',None)
plan['planningPreferences']['gardenOrder']=[]
G=D['G']+['Tower Row 1','Tower Row 2','Crate Crops'];kind=lambda n:'greenhouse' if n.startswith(('Production','Tower')) else 'tunnel' if n=='Cuke Tunnel' else 'field'
plan['gardens']=[{'id':f'g{i}','name':n,'type':kind(n),'active':True,'order':i,'soilN':None,'soilP':None,'soilK':None,'compost':None,'dtmFactor':1,'frost':kind(n)=='field','frostOffset':0,'curveMode':'crop','gapMode':'crop','open':'','close':'','notes':''} for i,n in enumerate(G)]
beds=[];P=[];V={};C={}
def bed(id,n,g,ty,w,l,x,y,rot,**k):beds.append({'id':id,'bed':n,'gardenId':g,'type':ty,'orient':'NS','w':w,'l':l,'note':'','active':True,'px':{'x':round(x,2),'y':round(y,2),'rot':rot},**k})
for i,(g,n,o,w,l,x,y) in D['B'].items():
    bed('b'+i,n,f'g{g}','RB',w,l,(x-OX)*K,(y-OY)*K,90 if o=='E' else 0)
def crop(i,name,color,fam=None,**k):
    if i not in C:C[i]={'id':i,'name':name,'color':color,**({'family':fam or 'Aster','method':'TP','inRow':12,'rowSp':12,'gh':4,'tray':72,'spc':1,'dtm':60,'hw':30,'yBasis':'plant','yield':1,'mk':1,'baseUnit':'each','price':1} if i.startswith('c_') else {}),**k}
def variety(c,v):
    if not v:return None
    k=(c,v)
    if k not in V:
        V[k]={'id':f'v{len(V)}','cropId':c,'name':v.replace(' F1','')}
        if v in PH:
            d=open(KIT+PH[v]+'.webp','rb').read();h=put(d);V[k]['photo']={'sha256':h,'mime':'image/webp','name':PH[v]+'.webp','size':len(d)}
    return V[k]['id']
def planting(bed,c,v,a,h,e,**k):
    q={'id':f'p{len(P):04}','bedId':bed,'date':day(a),'cropId':c,'dtm':int(h-a),'hw':int(e-h+1),'harvestMode':'window','turnover':7,'timingMode':'manual',**k};vi=variety(c,v)
    if vi:q['varietyId']=vi
    P.append(q);return q
by=collections.defaultdict(list)
for p in D['P']:by[p[0]].append(p)
for bi,l in by.items():
    L=D['B'][str(bi)][4];start=collections.Counter()
    for p in l:
        _,ci,v,sow,at,h,e,rows,inr,rsp,pl,y,u,m,cell,ln,s,r0,tape=p;cn,col=D['C'][ci];cid=CROPS[ci];crop(cid,NAME.get(ci,cn),col,FAM.get(cid))
        C[cid].update(baseUnit=u,price=round(m/y,2) if y else 1,method='TP' if sow else 'DS',mk=1)
        k=dict(inRow=inr,rowSp=rsp,rowsPerBed=rows,**({'yield':round(y/(ln if cid in FT else pl),4)} if y else {}))
        if bi in(110,122,123,124):ln=L
        ln={6.7:20/3 if L==20 else 40/6}.get(ln,ln)
        if r0 is not None and (r0 or any(q is not p and q[4]<=e and q[6]>=at and (q[17] or 0)!=r0 for q in l)) and ln<L:
            tot=round(rows*L/ln)
            if tot<r0+rows:tot=max(q[17]+q[7] for q in l if q[17] is not None)
            k.update(rowsPerBed=tot,ft=round(min(L,ln*tot/rows),2),bedLayout={'v':1,'groupId':f'split:{bi}','rowStart':r0,'rowCount':rows,'startFt':0})
        elif ln<L-.1:
            k.update(ft=round(ln,2),startFt=round(start[at],2));start[at]+=ln
        if y and m:k['price']=round(m/y,4)
        q=planting(f'b{bi}',cid,v or None,at,h,e,**k)
        if sow:q['sowOn']=day(sow)
# towers: 16 a row, planted again every 28 days
crop('lettuce_head','Lettuce','#b2c98d');crop('basil','Basil','#454d97');C['lettuce_head'].update(price=2.75)
for r in (1,2):
    for i in range(16):bed(f't{r}-{i+1}',str(i+1),f'g{16+r}','36 Site',2.5,2.5,939.5 if r==1 else 949.5,498+7.05*i,0)
def cyc(r,i,c,v,s0,z):
    for s in range(s0,z+1,28):planting(f't{r}-{i}',c,v,s+21,s+49,s+49,turnover=0,towerCycle={'v':1,'days':28,'replantSameDay':True})
i=1
for n,s in ((7,90),(7,97),(2,104)):
    for _ in range(n):cyc(1,i,'lettuce_head','Expertise Salanova',s,s+140);i+=1
i=1
for n,s in ((5,104),(7,111)):
    for _ in range(n):cyc(2,i,'lettuce_head','Expertise Salanova',s,s+140);i+=1
for s,z in ((102,214),(109,193),(116,200),(123,207)):cyc(2,i,'basil','Renee Prospera',s,z);i+=1
# crates
bed('crates','Flower Crates','g19','CT',0,0,948,671,0,ct='ct_crate',count=154,potLayout={'columns':48,'across':24,'gapFt':0,'aisleFt':0})
CR=[('Calla','#b94a78','59,3,3,999,115,142,149;94,3,3,999,150,177,184;122,3,3,999,178,205,212;157,3,3,999,213,240,247'),('Gladiolus','#dfadb8','59,5,5,999,139,152,159;94,5,5,999,174,187,194;122,5,5,999,202,215,222'),('Lily','#b94a5d','59,9,9,999,134,185,192;94,9,9,999,169,220,227;122,9,9,999,197,248,255;157,9,9,999,232,283,290'),('Lisianthus','#d38c95','59,3,15,999,164,184,191;122,2,10,52,192,212,219'),('Snapdragon','#b94a4f','59,4,6,17,117,140,147;94,4,6,52,152,175,182;122,4,6,80,180,203,210;213,4,6,178,278,301,308'),('Stock','#d38c8d','59,3,3,17,107,120,127;94,3,3,52,142,155,162;213,3,3,171,261,274,281'),('Sunflower, single','#d3948c','122,4,5,999,172,178,185;157,4,5,999,207,213,220;185,4,5,999,235,241,248;213,4,5,999,263,269,276;248,4,5,999,298,304,311')]
for n,col,t in CR:
    cid='c_'+n.lower().split(',')[0]+'x';crop(cid,n,col)
    for x in t.split(';'):
        a,np,cr,sw,h,e,z=map(int,x.split(','));planting('crates',cid,None,a,h,e,ft=cr,perC=10)
plan.update(beds=beds,plantings=P,varieties=list(V.values()),crops=list(C.values()))
json.dump(plan,open('/tmp/mapw/hisplan.json','w'))
with zipfile.ZipFile('/tmp/mapw/his.zip','w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('plan.json',json.dumps(plan));z.writestr('manifest.json','{}')
    for h,d in files.items():z.writestr('files/'+h,d)
print(len(beds),len(P),len(V),len(C),[k for k in V if k[1] not in PH])
