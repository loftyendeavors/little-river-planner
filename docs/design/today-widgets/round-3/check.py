"""python3 check.py: presses through press.html in Chrome, on a laptop and a phone."""
import asyncio,os
from playwright.async_api import async_playwright
U='file://'+os.path.dirname(os.path.abspath(__file__))+'/press.html';ok=bad=0
def t(n,v):
    global ok,bad
    ok+=bool(v);bad+=not v
    if not v:print('FAIL',n)
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for nm,w,h in(('laptop',1707,842),('small laptop',1366,768),('phone',390,844),('narrow',360,740)):
      ph=w<900;c=await b.new_context(viewport={'width':w,'height':h},has_touch=ph,is_mobile=ph);g=await c.new_page();er=[];g.on('pageerror',lambda e:er.append(str(e)));await g.goto(U);await g.wait_for_timeout(400)
      cur=lambda:g.evaluate("()=>{const l=[...document.querySelectorAll('.now')];return[l.length,l.at(-1).dataset.id]}");cnt=lambda:g.evaluate("()=>document.querySelector('[data-count]').textContent")
      t(nm+' starts',(await cur())==[1,'doors'] and await cnt()=='8 jobs, 2 late')
      if nm=='laptop':
        await g.locator('.now .k.g').click();
        for i in range(3):
          await g.wait_for_timeout(50);await g.screenshot(path=f'/tmp/wv/s{i}.png')
        await g.wait_for_timeout(500);await g.locator('[data-do=undo]').click();await g.wait_for_timeout(500);t('undo',(await cur())==[1,'doors'])
      seen=[]
      for i in range(12):
        k=await cur();seen.append(k[1])
        f=await g.evaluate("""()=>{const n=document.querySelector('.now'),l=document.querySelector('.lc'),t=document.querySelector('.then'),o=[],L=l.getBoundingClientRect();n.querySelectorAll('img,button').forEach(e=>{const r=e.getBoundingClientRect();if(r.right>L.right-15||r.left<L.left+15)o.push('off '+(e.textContent||'photo'))});n.querySelectorAll('h3,p,button,b,small').forEach(e=>{const q=document.createRange();q.selectNodeContents(e);const r=q.getBoundingClientRect();if(r.width&&(r.right>L.right-8||r.left<L.left+8))o.push('wide '+e.textContent)});const last=n.lastElementChild.getBoundingClientRect().bottom,m=t.style.visibility=='hidden'?L.bottom:t.getBoundingClientRect().top;if(last>m+1)o.push('full '+Math.round(last-m));return o}""")
        t(f'{nm} {k[1]} fits {f}',not f)
        if k[1] in('heads','sow','water','rest'):await g.screenshot(path=f'/tmp/wv/w-{w}-{k[1]}.png')
        if k[1]=='rest':break
        ms=await g.evaluate("""async()=>{const k=document.querySelector('.now .k.g'),s=performance.now();k.click();while(document.querySelectorAll('.now').length>1&&performance.now()-s<2000)await new Promise(requestAnimationFrame);return performance.now()-s}""")
        t(f'{nm} slide {ms:.0f} ms',ms<400)
        if i==1 and not ph:t('kale label quiet',await g.evaluate("()=>document.querySelector('[data-tag=\"0\"]').classList.contains('dn')&&document.querySelector('[data-tag=\"0\"] b').textContent=='Sown'"))
      t(nm+' order '+str(seen),seen==['doors','kale','cukes','heads','tom','set','sow','thrips','out','water','rest']);t(nm+' all done',await cnt()=='All done')
      await g.reload();await g.wait_for_timeout(300)
      await g.locator('.ls').click();await g.wait_for_timeout(700)
      if ph:
        await g.locator('.pl [data-tick=kale]').click();await g.wait_for_timeout(200);t(nm+' tick',await cnt()=='7 jobs, 1 late');t(nm+' no sideways',await g.evaluate('()=>document.documentElement.scrollWidth<=innerWidth'));await g.screenshot(path=f'/tmp/wv/{nm}.png')
      else:
        t(nm+' drawer in',await g.evaluate("()=>{const r=document.querySelector('.dr').getBoundingClientRect();return r.right<innerWidth&&r.left>0}"));await g.locator('.dr [data-tick=kale]').click();await g.wait_for_timeout(200);t(nm+' tick',await cnt()=='7 jobs, 1 late')
        await g.keyboard.press('Escape');await g.wait_for_timeout(500);t(nm+' drawer out',await g.evaluate("()=>document.querySelector('.dr').getBoundingClientRect().left>=innerWidth&&document.activeElement.className=='ls'"))
        await g.locator('[data-tag="6"]').hover();await g.wait_for_timeout(350);await g.locator('.mn [data-go=set]').click();await g.wait_for_timeout(450);t(nm+' tower job opens',(await cur())==[1,'set'])
        await g.locator('.now [data-do=off]').click();await g.wait_for_timeout(450);t(nm+' put off, one job left at the towers',await g.evaluate("()=>document.querySelector('[data-tag=\"6\"] b').textContent")=='Pick 265 heads')
        if nm=='laptop':await g.mouse.move(900,820);await g.wait_for_timeout(300);await g.screenshot(path='/tmp/wv/lap.png')
        await g.locator('[data-tag="2"] button').click();await g.wait_for_timeout(450);await g.locator('.now [data-do=off]').click();await g.wait_for_timeout(450);t(nm+' I have some: then sow',await g.evaluate("()=>document.querySelector('.now .k.g').textContent")=='Sown')
        await g.locator('[data-do=undo]').click();await g.wait_for_timeout(450);await g.locator('.now .k.g').click();await g.wait_for_timeout(450);t(nm+' ordered is not sown',await g.evaluate("()=>document.querySelector('[data-tag=\"2\"] b').textContent")=='Seed ordered')
        for i in range(3):await g.evaluate("()=>document.querySelector('.now .k.g').click()")
        await g.wait_for_timeout(500);t(nm+' quick presses',(await cur())[0]==1)
      t(nm+' no errors '+str(er),not er);await c.close()
    await b.close();print(ok,'passed,',bad,'failed')
asyncio.run(go())
