import asyncio,json,re,os,base64,io
from playwright.async_api import async_playwright
from PIL import Image
async def m():
  out={};pics={}
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1300})
    g.on('console',lambda c:print(c.text[:1200]) if 'WK' in c.text else None)
    await g.goto('file:///tmp/tour/src/succ/design/successions/round-9/t9-f.html');await g.wait_for_timeout(1500)
    for k,sel,n in(('s_from','.scr',0),('s_kept','.scr',1),('ps_from','.ph1',0)):
      r=await g.evaluate('''([sel,n])=>{const e=[...document.querySelectorAll(sel)][n];const ab=u=>new URL(u,document.baseURI).href;e.querySelectorAll('.nav').forEach(x=>x.remove());e.querySelectorAll('img').forEach(i=>i.setAttribute('src',i.src));e.querySelectorAll('image').forEach(i=>i.setAttribute('href',ab(i.getAttribute('href'))));return{html:e.outerHTML,css:[...document.querySelectorAll('style')].map(s=>s.textContent).join('\\n'),u:[...e.querySelectorAll('img')].map(i=>i.src).concat([...e.querySelectorAll('image')].map(i=>i.getAttribute('href')))}}''',[sel,n])
      for u in set(r.pop('u')):
        if u not in pics:
          pth=u.replace('file://','');im=Image.open(pth);W=1180 if im.width>700 else 112;im=im.convert('RGB')
          if im.width>W:im=im.resize((W,round(im.height*W/im.width)))
          o=io.BytesIO();im.save(o,'WEBP',quality=80);pics[u]=['S'+str(len(pics)),'data:image/webp;base64,'+base64.b64encode(o.getvalue()).decode()]
        r['html']=r['html'].replace(u,'@@'+pics[u][0]+'@@')
      r['css']=re.sub(r'@font-face\{[^}]*\}','',r['css']);out[k]=r;print(k,len(r['html']))
    await b.close()
  json.dump({'pages':out,'pics':{i:d for i,d in pics.values()}},open('/home/claude/a-tour/docs/design/scout-tour/round-2/press/pages2.json','w'))
asyncio.run(m())
