"""Makes the page he opens on his phone, one file with everything in it. python3 build.py <round 5's Phone-layout-round-5.html, from the branch design/phone-layout-round-1>
Round 5's page gives the farm's plan, the font, the crest and the walk's pictures (made smaller here); the shared kit gives the photos; ../round-5 gives the walk itself, unchanged."""
import json,re,sys,os,base64,io,hashlib
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);OUT='Phone-layout-round-6.html';KIT=sys.argv[2] if len(sys.argv)>2 else '/home/claude/shared/kit'
s=open(sys.argv[1],encoding='utf8').read();dec=json.JSONDecoder().raw_decode;g=lambda r:re.search(r,s,re.S).group(1)
D,_=dec(s,s.index('const D=')+8);PICS,_=dec(s,s.index('const PICS=')+11)
def webp(im,q):b=io.BytesIO();im.save(b,'WEBP',quality=q,method=6);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def small(u,mx,q):
    im=Image.open(io.BytesIO(base64.b64decode(u.split(',',1)[1])));f=min(1,mx/max(im.size));im=im.resize((round(im.width*f),round(im.height*f)),Image.LANCZOS) if f<1 else im;return webp(im if im.mode in('RGB','RGBA') else im.convert('RGBA'),q)
STRIP={'full','cherry','cuke','pepper'} # thirteen frames in a row, each as wide as it is high
for k,u in PICS.items():
    if k in STRIP:
        im=Image.open(io.BytesIO(base64.b64decode(u.split(',',1)[1])));PICS[k]=webp(im.resize((13*340,340),Image.LANCZOS),40)
    else:PICS[k]=small(u,360,40)
NEW={'dahlia':'dahlia','marigold':'marigoldf','basil':'renee','straw':'strawflower','honey':'honeybee','queen':'queenbee','grape':'grapeburst','contessa':'contessa','bean':'dragon','carrot':'goldstar','cosmos':'cosmos','cucumber':'deltastar','eggplant':'eggplant','fennel':'fennel','kale':'chameleon','onion':'tropea','parsley':'laica','potato':'adirondack','lettuce':'salanova','radish':'donato','raspberry':'anne','blackberry':'ouachita','v_mellowstar':'mellow','v_oranos':'oranos','v_kardinata':'kardinata','v_mocha':'mocha','v_sunpeach':'sunpeach','v_sunorange':'sunorange','bachelor':'pinkbutton','susan':'prairie','yarrow':'yarrow','zinnia':'zinnia','rose':'rose','caraflex':'caraflex','napa':'napa','snap':'potomac','stock':'stoxrose'}
D['ph']={k:webp(Image.open(f'{KIT}/ph/{v}.webp').convert('RGB').resize((144,144),Image.LANCZOS),74) for k,v in NEW.items()}
# the forecast's own figures, read from his plan December 23: the week of July 19, and what a unit brings
t=open(KIT+'/data.js',encoding='utf8').read();W=json.loads(re.search(r'const TOT=(\[.*?\])',t).group(1));FC={}
for l in re.search(r'const FC=`(.*?)`',t,re.S).group(1).strip().split('\n'):
    p=l.split('|');w=[]
    for x in p[9].split():a,_,b=x.partition('*');w+=[float(a)]*int(b or 1)
    i=14-int(p[8]);FC[p[1]]=(w[i] if 0<=i<len(w) else 0,float(p[5])/float(p[4]))
NAME={'Tomatoes':['Tomatoes','Tomato, determinate'],'Tomatoes, cherry':['Tomato, cherry','Tomatoes, grape'],'Peppers':['Pepper'],'Cucumbers':['Cucumber'],'Basil':['Basil'],'Beans':['Bush bean'],'Carrots':['Carrots'],'Eggplant':['Asian Eggplant'],'Fennel':['Fennel'],'Kale':['Kale'],'Onions':['Onion'],'Parsley':['Parsley'],'Potatoes':['Potato'],'Bachelor’s button':['Bachelor’s Button'],'Black-eyed Susan':['Black Eyed Susan'],'Cosmos':['Cosmos'],'Marigold':['Marigold'],'Strawflower':['Strawflower'],'Yarrow':['Yarrow'],'Zinnia':['Zinnia']}
FCW={n:[round(sum(FC[x][0] for x in L),1),round(FC[L[0]][1],2)] for n,L in NAME.items()}
SEASON=101934 # as his plan says it
R5='../round-5/'
for f,h in (('walk-rules.js','eb59633c0454c08e'),('walk-problems.js','4ab5ec8429a4fa07')): assert hashlib.sha256(open(R5+f,'rb').read()).hexdigest()[:16]==h,f+' is not the finished walk\'s'
im=re.search(r'WMAP="([^"]+)"',s).group(1);r=lambda f:open(f,encoding='utf8').read()
R={'__CREST__':g(r'crest:`(.*?)`'),'__FONT__':g(r'font/woff2;base64,([^)]+)\)'),'__WMAP__':im,'__DATA__':json.dumps(D,ensure_ascii=False),'__PICS__':json.dumps(PICS),'__WALKCSS__':r(R5+'walk.css'),'__RULES__':r(R5+'walk-rules.js'),'__PROBLEMS__':r(R5+'walk-problems.js'),'__WALK__':r(R5+'walk.js'),'__FCW__':json.dumps(FCW,ensure_ascii=False),'__WKT__':json.dumps(W),'__SEASON__':str(SEASON)}
p=r('page.html')
for k,v in R.items(): assert k in p,k;p=p.replace(k,v)
open(OUT,'w',encoding='utf8').write(p);print(OUT,len(p.encode())//1024,'KB','season',SEASON,FCW)
