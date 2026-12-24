import json,base64,io
from PIL import Image
R='/home/claude/little-river-planner/'
G=['Hill Garden','Front Field North','Front Field South','Front Field Extension','Glass GH Garden East','Production House A','Production House B','Berry Patch','Berry Patch Small','FF Ext North','Pool Garden','Dahlia Garden','Glass GH Front','Glass GH Garden North','Glass GH Garden South','Cuke Tunnel','Raspberries']
B={}
def lay(i0,g,names,o,w,l,pts):
    for k,(n,p) in enumerate(zip(names,pts)): B[i0+k]=[g,str(n),o,w,l[k] if isinstance(l,list) else l,p[0],p[1]]
r=lambda x,y,dx,dy,n:[(x+i*dx,y+i*dy) for i in range(n)]
lay(0,0,range(1,5),'N',4,80,r(1335,800,21,0,4))
lay(4,1,[1,2,3,4,5,8,7,9,10,11,12,13,14,15],'N',3.5,20,[(1688,228),(1707,228),(1726,228),(1745,228),(1764,228),(1822,228),(1802,228)]+r(1841,228,19,0,7))
B[111]=[1,'6','N',3.5,20,1783,228]
lay(18,2,range(1,16),'N',3.5,20,r(1688,324,19.07,0,15))
lay(33,3,[1,2,3],'E',3,35,r(2081,292,0,17,3))
lay(36,4,[6,5,4,3,2,1],'E',3.5,[24,22,18,14,10,6],[(2443,636),(2440,617),(2432,598),(2424,578),(2417,559),(2409,540)])
lay(42,5,[1,2,3,4],'N',5,40,r(2239,849,-25,0,4)); lay(46,6,[1,2,3],'N',5,40,r(2358,851,-25,0,3))
lay(49,7,range(1,6),'E',3,50,r(1192,370,0,16.5,5)); lay(54,8,range(1,6),'E',3,21,r(1349,370,0,16.5,5))
lay(59,9,[1,2,3],'E',3.5,[12,18,20],[(2037,196),(2049,216),(2053,235)])
lay(62,10,range(1,5),'N',4,20,r(1094,690,23,0,4)); lay(125,10,range(5,9),'N',4,20,r(1094,774,23,0,4)); lay(129,10,range(9,13),'N',4,20,r(1094,858,23,0,4))
lay(66,11,range(1,6),'E',3.5,12,r(2121,525,0,24.8,5)); lay(71,11,range(6,11),'E',3.5,12,r(2064,525,0,24.8,5))
lay(76,12,[1,2,3,4],'N',4,15,[(2296,610),(2274,610),(2296,545),(2274,545)])
lay(80,13,[1,2,3,4],'E',3.5,[36,31,28,28],[(2335,474),(2325,455),(2319,436),(2319,417)])
lay(84,14,[1],'E',3.5,25,[(2354,682)]); lay(112,15,[1,2],'N',4,40,[(2098,849),(2119,849)])
lay(110,16,['Joan J 2026','Joan J 2027'],'N',2.4,36,[(2416,821),(2416,821)]); del B[111]; B[111]=[1,'6','N',3.5,20,1783,228]
lay(122,16,['Joan J','Anne','Polka'],'N',2,40,[(2391,840),(2407,839),(2399,837)])
P=[]
for s in open('plan.txt').read().strip().split('|'):
    a=s.split('~'); n=lambda x: None if x=='' else float(x) if '.' in x else int(x)
    P.append([int(a[0]),int(a[1]),a[2]]+[n(x) for x in a[3:12]]+[a[12]]+[n(x) for x in a[13:]])
crops=[c.split('~') for c in open('crops.txt').read().strip().split('|')]
D='/tmp/claude-tool-results/547b8de7-08b1-5a2d-8cdd-3e9388b61e9a/mcp-claude-in-chrome-blob-'
z1=Image.open(D+'1797977638123-rsikb5-112c8bd0.png').convert('RGB'); z2=Image.open(D+'1797977638124-wsiwc4-04100698.png').convert('RGB')
def uri(im,q=84,f='WEBP'):
    b=io.BytesIO(); im.save(b,f,quality=q); return 'data:image/%s;base64,'%f.lower()+base64.b64encode(b.getvalue()).decode()
ph={k:uri(z.crop((75,y,138,y+63))) for k,z,y in [('dahlia',z1,19),('marigold',z1,320),('basil',z1,420),('straw',z2,196),('honey',z2,315),('queen',z2,434),('grape',z2,553),('contessa',z2,672)]}
base=uri(Image.open(R+'docs/design/water-and-steering/pictures/30f5b52c89dc8d2b04f46bd939632484.webp').convert('RGB'),80)
woods=uri(Image.open(R+'docs/design/water-and-steering/pictures/30f5b52c89dc8d2b04f46bd939632484.webp').convert('RGB').crop((470,500,750,690)),80)
font=base64.b64encode(open('/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2','rb').read()).decode()
json.dump(dict(G=G,B=B,P=P,C=crops,ph=ph,base=base,woods=woods),open('data.json','w'),ensure_ascii=False)
open('font.b64','w').write(font); print(len(B),len(P),len(base),len(font))
