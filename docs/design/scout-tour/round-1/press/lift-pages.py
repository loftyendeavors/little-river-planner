import asyncio,json,re,os,base64,io
from playwright.async_api import async_playwright
from PIL import Image
src=open('/tmp/tour/grab.py').read();pre=src[:src.index("async def m():")];exec(pre)
R3='nurs/design/library/rating-board-3/round-3/';MP='map/design/library/rating-board-4/round-2/map-r2-3-phone'
Q={'l_today':(R4+'tasks','.stage > .lap',1,('Today','')),'l_map':('map/design/library/rating-board-4/round-2/map-r2-2-working','.scr',0,('Plan','Farm')),'l_fore':(R3+'fc3','.lp.one',0,('Harvest','Forecast')),'p_today':(R3+'sa1','.fr3',0,None),'p_map':(MP,'.ph0',1,None),'p_card':(MP,'.ph0',2,None)}
async def m():
  out={};pics={}
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1300})
    await g.set_content(f'<body><script>{rd(NAVD+"kit0.js")}\n{rd(NAVD+"kit.js")}\n{rd(NAVD+"shell.js")}\n{six}\nwindow.B6=b6</script>')
    bar={k:await g.evaluate('([a,b])=>B6(a,b,{late:{}})',list(v[3])) for k,v in Q.items() if v[3]}
    navcss=rd(NAVD+'base.css')+rd(NAVD+'sys.css')+rd(NAVD+'shell.css')
    for k,(f,sel,n,br) in Q.items():
      await g.goto('file://'+S+f+'-f.html');await g.wait_for_timeout(1300)
      r=await g.evaluate('''([sel,n])=>{const e=[...document.querySelectorAll(sel)][n];document.querySelectorAll('.mk,.fold').forEach(x=>x.remove());const ob=e.querySelector('.bx,.hdr,.nav');let box=null;if(ob){const a=ob.getBoundingClientRect(),R=e.getBoundingClientRect(),z=R.width/e.offsetWidth;box=[(a.x-R.x)/z,(a.y-R.y)/z,a.width/z];ob.remove()}
       const imgs=[...e.querySelectorAll('img')].map(i=>i.src).concat([...e.querySelectorAll('image')].map(i=>new URL(i.getAttribute('href'),document.baseURI).href));
       e.querySelectorAll('img').forEach(i=>i.setAttribute('src',i.src));e.querySelectorAll('image').forEach(i=>i.setAttribute('href',new URL(i.getAttribute('href'),document.baseURI).href));
       return{html:e.outerHTML,w:e.offsetWidth,h:e.offsetHeight,css:[...document.querySelectorAll('style')].map(s=>s.textContent).join('\\n'),imgs:[...new Set(imgs)],box}}''',[sel,n])
      for u in r.pop('imgs'):
        if u.startswith('data:') or u in pics:continue
        pth=u.replace('file://','');im=Image.open(pth);w0=im.width;W=1180 if 'land' in u or w0>700 else 112
        im=im.convert('RGBA' if im.mode in('RGBA','P') else 'RGB')
        if im.width>W:im=im.resize((W,round(im.height*W/im.width)),Image.LANCZOS)
        o=io.BytesIO();im.save(o,'WEBP',quality=80 if W<200 else 78,method=6);pics[u]=[f'P{len(pics)}','data:image/webp;base64,'+base64.b64encode(o.getvalue()).decode(),os.path.basename(pth)]
      r['css']=re.sub(r'@font-face\{[^}]*\}','',r['css']);r['bar']=bar.get(k)
      for u,(i,_,_n) in pics.items(): r['html']=r['html'].replace(u,'@@'+i+'@@')
      out[k]=r;print(k,r['w'],r['h'],len(r['html'])//1024,'KB html',len(r['css'])//1024,'KB css',r['box'])
    await b.close()
  json.dump({'pages':out,'pics':{i:d for i,d,_ in pics.values()},'names':{i:n for i,_,n in pics.values()},'navcss':navcss,'face':face},open('/tmp/tour/pages.json','w'));print(len(pics),'pictures',sum(len(d) for _,d,_ in pics.values())//1024,'KB')
asyncio.run(m())
# the bed's card, from its own drawing
async def c():
  d=json.load(open('/tmp/tour/pages.json'))
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200})
    await g.goto('file://'+S+'bed/design/crop-card/round-11/bed-card-1-f.html');await g.wait_for_timeout(1200)
    r=await g.evaluate('''()=>{document.querySelectorAll('.mk').forEach(x=>x.remove());const e=[...document.querySelectorAll('.bc')].find(e=>/Mocha/.test(e.textContent)&&/Record harvest/.test(e.textContent));e.querySelectorAll('img').forEach(i=>i.setAttribute('src',i.src));return{html:e.outerHTML,css:[...document.querySelectorAll('style')].map(s=>s.textContent).join('\\n')}}''')
    r['css']=re.sub(r'@font-face\{[^}]*\}','',r['css'])
    for u in set(re.findall(r'file://[^"\')]+',r['html'])):
      i='C'+str(len(d['pics']));im=Image.open(u[7:]).convert('RGB');im.thumbnail((160,160));o=io.BytesIO();im.save(o,'WEBP',quality=80);d['pics'][i]='data:image/webp;base64,'+base64.b64encode(o.getvalue()).decode();r['html']=r['html'].replace(u,'@@'+i+'@@')
    d['pages']['l_card']=r;await b.close()
  json.dump(d,open('/tmp/tour/pages.json','w'));print('card',len(r['html']))
asyncio.run(c())
