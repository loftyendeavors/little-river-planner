import asyncio,sys,json,re,os
from playwright.async_api import async_playwright
S='/tmp/tour/src/';R3='nurs/design/library/rating-board-3/round-3/';R4='nurs/design/library/rating-board-3/round-4/'
NAVD=S+'nav/design/shell/six-pages/'
rd=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',rd(S+'map/design/library/rating-board-1/UI-rating-board-1.html')).group(0)
six='\n'.join(rd(NAVD+'six.js').split('\n')[:2])
# name: file, selector, nth, bar(on,view), controls {id: how to find}
P={
'today':(R4+'tasks','.stage > .lap',1,('Today',''),{'ring':"cls:.jl:Spicy Greens>svg,span",'row':'cls:.jl:Spicy Greens','day':'txt:Thursday^cell','start':'txt:Start','print':'txt:Print','plan':'bar:Plan'}),
'farm':('map/design/library/rating-board-4/round-2/map-r2-1-concepts','.scr',2,('Plan','Farm'),{'open':'txt:Open ground','whole':'txt:Whole season','harvest':'bar:Harvest'}),
'bed':('map/design/library/rating-board-4/round-2/map-r2-2-working','.scr',0,('Plan','Farm'),{'card':'txt:Mocha^box','rec':'txt:Record harvest'}),
'season':(R3+'tl4','.lp',0,('Plan','Season'),{'bar':'txt:Lettuce, Gatsbi','open':'txt:Openings'}),
'fore':(R3+'fc3','.lp.one',0,('Harvest','Forecast'),{'gap':'txt:weeks none','row':'txt:Lettuce','picked':'txt:Picked'}),
'succ':('succ/design/successions/round-9/b2','.scr',1,('Harvest','Forecast'),{'plus':'txt:+','add':'txt:Add 3 sowings'}),
'orders':('chef/design/chef-and-orders/round-1/farm','.fr',1,None,{'approve':'txt:Approve, $159.50'}),
'nursery':(R4+'nursery','.lap',0,None,{'tray':'txt:Press the last tray^card','row':'cls:.jl:Spicy Greens'}),
'house':('grow/design/growing/round-1/house','.stage > .fr',0,None,{'plus':'txt:+','accept':'txt:Accept 80°','leave':'txt:Leave it','approve':'txt:Approve','health':'txt:Leaf mold'}),
'crops':(R3+'po-crops','.lp',1,('Crops',''),{'price':'txt:Confirm price'}),
'seed':(R4+'seeds','.lap',0,None,{'count':'txt:Count seed'}),
'yours':('shell/design/shell/round-2/shell-r2-saving-signin','.stage > .fr,.stage .fr',-1300,None,{'towers':'txt:Towers'}),
}
FIND='''([root,how])=>{const R=root.getBoundingClientRect(),k=how.slice(0,3),q=how.slice(4);let e=null;const all=[...root.querySelectorAll('*')];
 if(k=='bar'){const b=root.querySelector('#six').shadowRoot;e=[...b.querySelectorAll('span,em')].filter(x=>x.textContent.trim().startsWith(q)).pop()}
 if(k=='txt'){let[t,up]=q.split('^');e=all.filter(x=>x.textContent.trim()==t||(t.length>6&&x.textContent.trim().startsWith(t)&&x.children.length<2)).pop()||all.filter(x=>x.textContent.includes(t)).pop();if(!e)return null;const p=e.closest('.k,.K,.chp,button,.key');if(p&&!up)e=p;if(up=='cell')e=e.parentElement}
 if(k=='cls'){const[c,t]=q.split('>')[0].split(':');e=all.filter(x=>x.matches(c)&&x.textContent.includes(t))[0];if(e&&q.includes('>'))e=e.firstElementChild}
 if(!e)return null;const r=e.getBoundingClientRect();return[r.x-R.x,r.y-R.y,r.width,r.height].map(n=>Math.round(n*10)/10)}'''
async def m():
  only=sys.argv[1:]
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1300},device_scale_factor=1.4)
    g.on('pageerror',lambda e:print('ERROR',str(e)[:200]))
    await g.set_content(f'<body><script>{rd(NAVD+"kit0.js")}\n{rd(NAVD+"kit.js")}\n{rd(NAVD+"shell.js")}\n{six}\nwindow.B6=b6</script>');bars={}
    for k,v in P.items():
      if v[3]:bars[k]=await g.evaluate('([a,b,l])=>B6(a,b,{late:{}})',[v[3][0],v[3][1],0])
    css=face.replace('"IS"','"IS"')+rd(NAVD+'base.css')+rd(NAVD+'sys.css')+rd(NAVD+'shell.css')
    old=json.load(open('/tmp/tour/pg/rects.json')) if os.path.exists('/tmp/tour/pg/rects.json') else {}
    for k,(f,sel,n,bar,ctl) in P.items():
      if only and k not in only: continue
      await g.goto('file://'+S+f+'-f.html');await g.wait_for_timeout(1300)
      info=await g.evaluate('''([sel,n,bar,css])=>{let e=n<0?[...document.querySelectorAll(sel)].find(x=>x.offsetWidth==-n&&x.offsetHeight>500):[...document.querySelectorAll(sel)][n];if(!e)return'none';document.querySelectorAll('.mk').forEach(x=>x.remove());const s=document.createElement('div');s.className='sheet';s.style.cssText='padding:0;width:max-content;background:#fff;zoom:1';e.id='ROOT';e.style.margin=0;
        let host=null;const W=e.offsetWidth,wide=W>1600;
        if(bar){const ob=(e.querySelector('.bx,.hdr,.nav')||[...e.children].find(x=>/Loose ends/.test(x.textContent)&&x.offsetHeight<80)||[...e.querySelectorAll('*')].find(x=>/Little River/.test(x.textContent)&&/Loose ends/.test(x.textContent)&&x.offsetHeight<80&&x.offsetWidth>1000));host=document.createElement('div');host.id='six';const sh=host.attachShadow({mode:'open'});sh.innerHTML='<style>'+css.replace(/body\\{/g,'xx{')+'.bx{position:static!important;margin:0!important;width:100%!important;zoom:'+(wide?1:.88)+'}</style>'+bar;
          if(wide&&ob){const r=ob.getBoundingClientRect(),R=e.getBoundingClientRect(),z=R.width/e.offsetWidth;host.style.cssText=`position:absolute;left:${(r.x-R.x)/z}px;top:${(r.y-R.y)/z}px;width:${r.width/z}px;z-index:5`;ob.style.visibility='hidden';if(getComputedStyle(e).position=='static')e.style.position='relative';e.append(host)}else{host.style.cssText='width:'+(W-48)+'px;padding:12px 24px 0';const w=document.createElement('div');w.style.cssText='background:#e4ebe7;width:'+W+'px;border-radius:16px;overflow:hidden';e.id='';e.replaceWith(w);w.append(host,e);w.id='ROOT';e=w}}
        s.append(e);document.body.replaceChildren(s);document.body.style.cssText='margin:0;background:#fff';return[W,e.offsetHeight,!!host,e.className]}''',[sel,n,bars.get(k),css])
      print(k,info)
      if info=='none':continue
      await g.wait_for_timeout(300);h=await g.query_selector('#ROOT');o={'size':info[:2]}
      for c,how in ctl.items():
        o[c]=await g.evaluate(FIND,[h,how])
        if not o[c]:print('   no',c)
      old[k]=o;await h.screenshot(path=f'/tmp/tour/pg/{k}.png')
    json.dump(old,open('/tmp/tour/pg/rects.json','w'));await b.close()
asyncio.run(m())
