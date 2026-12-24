"""python3 press-test.py: does the job on successions-press-it.html with real clicks, laptop and phone. Run through flock /tmp/chrome.lock."""
import asyncio,os
from playwright.async_api import async_playwright
U='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)),'successions-press-it.html')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for name,vw,vh,touch in(('laptop',1707,900,0),('small laptop',1280,720,0),('phone',390,844,1)):
      c=await b.new_context(viewport={'width':vw,'height':vh},has_touch=bool(touch));g=await c.new_page();g.set_default_timeout(6000);err=[];g.on('pageerror',lambda e:err.append(str(e)));await g.goto(U);await g.wait_for_function('window.ok');n=0
      async def do(sel,what,want):
        nonlocal n;l=g.locator(sel).first
        await (l.tap() if touch else l.click());n+=1;await g.wait_for_timeout(120);t=(await g.locator('#app').inner_text()).replace('\n',' ');print(name,'ok ' if want in t else 'NO ',what,'' if want in t else t[:600])
      bed=lambda k:f'[data-b="{k}"]';act=lambda a:f'[data-a="{a}"]';N='Front Field North ';S='Front Field South '
      await do(bed(N+'10'),'an open bed first','North 10: what goes in?')
      await do(act('crop:bean_bush'),'then the crop: it takes the sowing','Sow Jun 26')
      await do(bed(N+'11'),'next bed','Sow Jul 17')
      await do(bed(N+'2'),'a bed of the same family says why','the same family')
      await do(act('esc'),'another bed','Sow Jul 17')
      await do(bed(N+'5'),'a taken bed says why','Onions')if touch else None
      if touch:await do(act('g:Front Field South'),'the other garden','South 2')
      await do(bed(S+'6'),'sowing 4','Sow Aug 7')
      await do(act('rest'),'Scout does the rest','7 lb every week')
      await do('.skey'+act('undo'),'undone in one press','Sow Aug 7')
      await do(bed(S+'10'),'sowing 5','7 lb every week')
      await do(bed(S+'10'),'pick it up','Take it out')
      await do(act('out'),'take it out','Sow Aug 7')
      await do(bed(S+'10'),'and back','7 lb every week')
      await do('.xsow >> nth=2','press sowing 3 under the weeks','Take it out')
      await do(act('shift:7'),'a week later','Sow Jul 3')
      await do(act('shift:-7'),'and back','Sow Jun 26')
      if touch:await do(act('g:FF Ext North'),'the other garden','Ext North')
      await do(bed('FF Ext North 3'),'move it to another bed','Sow Jun 26')
      await do(act('esc'),'done','7 lb every week')
      await do(act('add'),'add','Added 4 sowings')
      await do('.skey'+act('undo'),'undo','Add 4 sowings')
      await do(act('want:1'),'8 lb a week','8 lb')
      print(name,n,'presses; errors:',err or 'none');await c.close()
    await b.close()
asyncio.run(m())
