import asyncio,json
from playwright.async_api import async_playwright
S='/tmp/tour/src/';R3='nurs/design/library/rating-board-3/round-3/';R4='nurs/design/library/rating-board-3/round-4/';M='map/design/library/rating-board-4/round-2/map-r2-3-phone'
P={'mon':(R3+'sa1','.fr3',0),'mapday':(M,'.ph0',1),'mapcard':(M,'.ph0',2),'mapseason':(M,'.ph0',0),'house':('grow/design/growing/round-1/phone','.ph0',0),'send':('grow/design/growing/round-1/phone','.ph0',3),'nurs':(R4+'nursery','.fr3',0),'farm':('shell/design/shell/round-2/shell-r2-saving-signin','.ph0','Little River Farm'),'order':('chef/design/chef-and-orders/round-1/farm','.ph0',0)}
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':900,'height':1000},device_scale_factor=2)
    for k,(f,s,n) in P.items():
      await g.goto('file://'+S+f+'-f.html',wait_until='load');await g.wait_for_timeout(1000)
      ok=await g.evaluate('''([s,n])=>{const L=[...document.querySelectorAll(s)];const e=typeof n=='number'?L[n]:L.find(x=>x.textContent.replace(/^[^A-Z]*/,'').includes(n));if(!e)return 0;document.querySelectorAll('.mk').forEach(x=>x.remove());const w=document.createElement('div');w.className='sheet';w.style.cssText='padding:0;width:max-content;zoom:1';e.id='ROOT';e.style.margin=0;w.append(e);document.body.replaceChildren(w);e.style.borderRadius='0';e.style.boxShadow='none';e.style.border='0';return [e.offsetWidth,e.offsetHeight,e.className]}''',[s,n]);print(k,ok)
      if ok:
        h=await g.query_selector('#ROOT');await h.screenshot(path=f'/tmp/tour/pg/p_{k}.png')
    await b.close()
asyncio.run(m())
