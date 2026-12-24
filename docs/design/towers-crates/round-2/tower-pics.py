"""Pictures of whole towers from round 1's own tower and plants, relit: one light from the left, a shadow under every plant, clean leaf edges.
python3 tower-pics.py : writes tw/<name>.webp (transparent) and tw/geo.json (how high each section stands, 0 to 1)."""
import json,base64,io,os,numpy as np
from PIL import Image,ImageFilter
from scipy import ndimage as nd
from playwright.sync_api import sync_playwright
R1='../round-1/';s=open(R1+'assets.js').read();A=json.loads(s[s.index('{'):s.rindex('}')+1])
def dec(u):return Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGBA')
def enc(i):b=io.BytesIO();i.save(b,'WEBP',quality=92);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
for k,P in A['plants'].items():
    a=np.array(dec(P['img'])).astype(float);al=a[...,3]
    lab,n=nd.label(al>110);sz=nd.sum(al>110,lab,range(1,n+1));keep=nd.binary_fill_holes(lab==1+int(np.argmax(sz)))&(al>110)
    core=nd.binary_erosion(keep,iterations=3);idx=nd.distance_transform_edt(~core,return_indices=True)[1];rim=~core
    a[...,:3][rim]=a[...,:3][idx[0],idx[1]][rim]          # the edge takes the leaf's own color, not the photo's background
    m=nd.gaussian_filter(nd.binary_erosion(keep,iterations=1).astype(float),.8)
    g=a[...,:3].mean(-1,keepdims=True);sat,br={'codex':(1.25,1.16)}.get(k,(.90,1.0));a[...,:3]=np.clip((g+(a[...,:3]-g)*sat)*br,0,255);a[...,3]=m*255;P['img']=enc(Image.fromarray(a.astype('uint8')))
JS=open(R1+'real.js').read()+open(R1+'t.js').read()
# one light: leaves on the right and behind step back; every shadow falls on what is below it
JS=JS.replace("${hid?' style=\"filter:brightness(.86) saturate(.72)\"':''}","${window.FLAT?'':` style=\"filter:brightness(${(hid?.66:1.04-.0024*(q.d+45)).toFixed(3)}) saturate(${hid?.8:1})\"`}")
JS=JS.replace("(hid?'':`<g clip-path=\"url(#${id}c)\" opacity=\".5\">","(hid||window.FLAT?'':`<g opacity=\".72\">")
S7="[[['E',11]],[['K',11]],[['C',11]],[['Y',11]],[['E',9],['K',2]],[['K',6],['C',5]],[['C',3],['Y',8]]]"
JOB={**{f't{i}':f"TW(byLevel({S7}[{i}]),{{h:1500,up:10,src:'big',g:1.16}})" for i in range(7)},'fill':f"TW((l,p)=>l<6?byLevel({S7}[4])(l,p):'',{{h:1500,up:10,src:'big',g:1.16}})",'empty':"TW(()=>'',{h:1500,up:10,src:'big'})",
 'p1':"TW(every,{h:1500,up:10,src:'big',g:1.05})",'p2':"TW(opp('G'),{h:1500,up:10,src:'big',g:1.6})",'p3':"TW(opp1('G'),{h:1500,up:10,src:'big',g:1.6})",'p4':"TW(own,{h:1500,up:10,src:'big',g:1.05})"}
os.makedirs('tw',exist_ok=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':1200,'height':1600});g.on('pageerror',lambda e:print('ERROR',e))
    open('/tmp/tc/tp.html','w').write('<!DOCTYPE html><meta charset=utf-8><style>*{margin:0}body{background:transparent}svg{display:block;overflow:hidden!important}</style><body><script>window.A='+json.dumps(A)+';'+JS+'\nwindow.go=(c,f)=>{window.FLAT=f;document.body.innerHTML=eval(c);return real.g}</script>')
    g.goto('file:///tmp/tc/tp.html');geo={}
    for n,c in JOB.items():
        im=[]
        for f in(0,1):
            G=g.evaluate('([c,f])=>go(c,f)',[c,f]);g.wait_for_timeout(500);im.append(np.array(Image.open(io.BytesIO(g.locator('svg').first.screenshot(omit_background=True))).convert('RGBA')).astype(float))
        lit,flat=im;al=flat[...,3:]/255;la=np.maximum(lit[...,3:]/255,1e-3)
        rgb=lit[...,:3];h,w=al.shape[:2]
        out=np.dstack([np.clip(rgb,0,255),al[...,0]*255]).astype('uint8');I=Image.fromarray(out);I=I.resize((round(w*1200/h),1200),Image.LANCZOS);I.save(f'tw/{n}.webp',quality=86,method=6)
        geo[n]=dict(w=w/h,rows=[(r+10*G['cm'])/h for r in G['rows']],cm=G['cm']/h)
    json.dump(geo,open('tw/geo.json','w'));b.close();print(geo['t0'])
