"""python3 check.py [folder]: presses through press.html on a laptop and a phone, with mouse, finger and keys. Pictures go to the folder."""
import sys,os,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));O=sys.argv[1] if len(sys.argv)>1 else '/tmp/widg/s';os.makedirs(O,exist_ok=True)
bad=[]
def ok(n,v,x=''):print(('ok   ' if v else 'FAIL ')+n,x if not v else '');bad.append(n) if not v else None
ORD="[...document.querySelectorAll('.wgrid .wg')].map(e=>e.dataset.id).join(' ')"
OVER="()=>{const p=[...document.querySelectorAll('.wgrid .wg')].map(e=>[e.dataset.id,e.getBoundingClientRect()]);const o=[];p.forEach(([a,r],i)=>p.slice(i+1).forEach(([b,q])=>{if(r.left<q.right-1&&q.left<r.right-1&&r.top<q.bottom-1&&q.top<r.bottom-1)o.push(a+'/'+b)}));return o.join(' ')}"
IMG="[...document.images].filter(i=>!i.naturalWidth).length+[...document.querySelectorAll('svg image')].filter(i=>!i.getAttribute('href')||i.getAttribute('href')=='undefined').length"
SPILL="()=>[...document.querySelectorAll('.wg')].filter(w=>!w.closest('.arr')&&w.scrollHeight>w.clientHeight+1).map(w=>w.dataset.id+w.className).join(' ')"
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    async def new(w,h,**k):
        c=await b.new_context(viewport={'width':w,'height':h},**k);g=await c.new_page();g.on('pageerror',lambda e:ok('no script error',False,str(e)));await g.goto('file://'+os.path.abspath('press.html'));await g.wait_for_timeout(400);return g
    g=await new(1707,890);shot=lambda n:g.screenshot(path=f'{O}/{n}.png');e=g.evaluate
    await shot('l-today');ok('pictures all there',await e(IMG)==0,await e(IMG))
    for d in'AJW':
        for v in('full','alarm','small'):
            if v=='small' and d!='A':continue
            await g.select_option('[name=farm]',v)
            if v!='small':await g.select_option('[name=day]',d)
            await g.wait_for_timeout(600)
            for w in(0,1):
                s=await e(SPILL),await e(OVER);ok(f'nothing spills {d} {v} {"farm" if w else "today"}',s==('',''),s)
                if v!='small' or 1:await g.click('[data-act=farm]');await g.wait_for_timeout(500)
    await g.select_option('[name=farm]','empty');await shot('l-empty')
    await g.select_option('[name=farm]','full');await g.select_option('[name=day]','J');await g.click('[data-act=farm]');await g.wait_for_timeout(600);await shot('l-farm')
    await g.click('[data-act=arrange]');await g.wait_for_timeout(600);await shot('l-arr');o0=await e(ORD);ok('column opens in its order',o0.startswith('orders picking house'),o0)
    # mouse: drag Orders below Picking
    r=await g.locator('.wgrid [data-id=orders]').bounding_box();t=await g.locator('.wgrid [data-id=picking]').bounding_box()
    await g.mouse.move(r['x']+80,r['y']+120);await g.mouse.down();await g.mouse.move(r['x']+90,r['y']+160,steps=4);await g.mouse.move(r['x']+90,t['y']+t['height']-10,steps=12);await g.wait_for_timeout(500);await shot('l-drag');await g.mouse.up();await g.wait_for_timeout(600)
    o1=await e(ORD);ok('mouse moves it',o1.startswith('picking orders'),o1);ok('nothing overlaps after a drop',await e(OVER)=='',await e(OVER))
    await g.click('[data-act=undoarr]');await g.wait_for_timeout(500);ok('Undo puts it back',await e(ORD)==o0,await e(ORD))
    await g.focus('.wgrid [data-id=orders]');await g.keyboard.press('ArrowDown');await g.wait_for_timeout(500);ok('keys move it',(await e(ORD)).startswith('picking orders'));await g.keyboard.press('ArrowUp');await g.wait_for_timeout(500);ok('and back, focus kept',await e(ORD)==o0 and await e("document.activeElement.dataset.id")=='orders',await e("document.activeElement.outerHTML.slice(0,80)"))
    await g.keyboard.press('+');await g.wait_for_timeout(500);ok('+ makes it larger','T' in await e("document.querySelector('.wgrid [data-id=orders]').className"));await g.keyboard.press('Delete');await g.wait_for_timeout(500);ok('Delete takes it away','orders' not in await e(ORD))
    n=await g.locator('.gi').count();await g.click('[data-add=weeks]');await g.wait_for_timeout(500);ok('Add puts it first',(await e(ORD)).startswith('weeks'),await e(ORD));ok('and it leaves the gallery',await g.locator('.gi').count()==n-1);await shot('l-added')
    await g.click('[data-set=W]');await g.wait_for_timeout(500);ok('a ready-made set',(await e(ORD))=='buy weeks money gaps night weather',await e(ORD));await g.click('[data-act=undoarr]');await g.wait_for_timeout(400)
    await g.click('.tb0:text("Plan")');ok('leaving asks once',await g.locator('.ask1').count()==1);await shot('l-ask');await g.click('[data-act=keepon]');await g.click('[data-act=save]');await g.wait_for_timeout(500);ok('saved',(await e(ORD)).startswith('weeks') or 'picking' in await e(ORD),await e(ORD));await shot('l-saved')
    await g.click('.say1 [data-act=undo]');await g.wait_for_timeout(500);ok('and undone',(await e(ORD)).startswith('orders'),await e(ORD))
    await g.click('[data-act=scout]');ok('Scout silent: widgets stay, her line goes',await g.locator('.wgrid .wg').count()>5 and await g.locator('.offer').count()==0)
    # phone
    g=await new(390,844,has_touch=True,is_mobile=True,device_scale_factor=2);e=g.evaluate;await shot('p-today');ok('phone: pictures',await e(IMG)==0);ok('phone: no sideways scroll',await e('document.documentElement.scrollWidth')<=390,await e('document.documentElement.scrollWidth'))
    for d in'AJW':
        await g.select_option('[name=day]',d);await g.wait_for_timeout(600);s=await e(SPILL),await e(OVER);ok('phone: nothing spills '+d,s==('',''),s)
    await g.select_option('[name=day]','J');await g.tap('.jump');await g.wait_for_timeout(900);await shot('p-farm');ok('jump bar leaves when the farm is there',await e("getComputedStyle(document.querySelector('.jump')).display")=='none')
    await g.locator('[data-act=arrange]').scroll_into_view_if_needed();await g.tap('[data-act=arrange]');await g.wait_for_timeout(500);await g.tap('.wgrid [data-id=house] .hz');await g.wait_for_timeout(300);await shot('p-arr');ok('a press picks it',await g.locator('.wg.sel').count()==1)
    o0=await e(ORD);await g.tap('[data-mv="-1"]');await g.wait_for_timeout(500);ok('Up moves it',(await e(ORD)).startswith('house orders'),await e(ORD))
    c=await g.context.new_cdp_session(g);r=await g.locator('.wgrid [data-id=house]').bounding_box();x,y=r['x']+100,r['y']+130
    T=lambda k,yy:c.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[] if k=='touchEnd' else [{'x':x,'y':yy}]})
    await T('touchStart',y)
    for i in range(1,16):await T('touchMove',y+i*14);await g.wait_for_timeout(16)
    await g.wait_for_timeout(400);await shot('p-drag');await T('touchEnd',0);await g.wait_for_timeout(600);ok('a finger drags it',not (await e(ORD)).startswith('house'),await e(ORD));ok('phone: nothing overlaps',await e(OVER)=='')
    small=await e("()=>[...document.querySelectorAll('.fr3 button,.fr3 .pk,.fr3 [data-act]')].filter(e=>e.offsetWidth&&!e.closest('.nb3')&&(e.offsetHeight<48||e.offsetWidth<48)).map(e=>e.textContent.trim()+e.offsetWidth+'x'+e.offsetHeight).join('; ')");ok('phone: every key 48 or more',small=='',small)
    await g.tap('.x1[data-x=orders]');await g.wait_for_timeout(400);ok('× takes it away','orders' not in await e(ORD))
    if await g.locator('[data-act=gal]').count()==0:await g.tap('.wg.sel .sb1, .wg.sel header');await g.wait_for_timeout(300)
    await g.tap('[data-act=gal]');await g.wait_for_timeout(300);await shot('p-gal');await g.tap('[data-add=orders]');await g.wait_for_timeout(300);await g.tap('[data-act=galdone]');await g.wait_for_timeout(300);ok('added on the phone',(await e(ORD)).startswith('orders'),await e(ORD));await g.tap('[data-act=save]');await g.wait_for_timeout(400);await shot('p-saved')
    for w in(360,430):
        g=await new(w,800,has_touch=True,is_mobile=True);e=g.evaluate
        for d in'AJ':
            await g.select_option('[name=day]',d);await g.wait_for_timeout(600);s=await e(SPILL),await e(OVER),await e('document.documentElement.scrollWidth')<=w;ok(f'{w} wide, {d}',s==('','',True),s)
    await b.close();print('FAILED: '+'; '.join(bad) if bad else 'all passed')
asyncio.run(main())
