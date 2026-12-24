"""python3 mix/board.py: fresh-2-mix.png, pictures of the page itself in its states."""
import asyncio,os,sys
from playwright.async_api import async_playwright
H=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/..');P='file://'+H+'/fresh-2-press-it.html';T='/tmp/fresh/b';os.makedirs(T,exist_ok=True);sys.path.insert(0,H)
import pic
L=[('today',[]),('press',['.tg[data-job=cuke]']),('list',['esc','[data-act=list]']),('garden',['esc','[data-nav=Map]','[data-gar="2"]','[data-bed=b18]']),('oct',['esc','[data-act=whole]','[data-mon="6"]']),('harvest',['[data-nav=Harvest]'])]
Q=[('today',[]),('press',['.r[data-job=cuke]']),('map',['.cls','[data-nav=Map]']),('garden',['.gr[data-gar="2"]'])]
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for pre,W,Ht,m,S in(('l',1707,842,False,L),('p',390,800,True,Q)):
      c=await b.new_context(viewport={'width':W,'height':Ht},device_scale_factor=1.6 if m else 1.25,is_mobile=m,has_touch=m,screen={'width':W,'height':Ht});g=await c.new_page();await g.goto(P);await g.wait_for_function('window.ready',timeout=40000);await g.wait_for_timeout(700)
      for n,st in S:
        for q in st:
          if q=='esc':await g.keyboard.press('Escape')
          else:await g.locator(q).first.click()
          await g.wait_for_timeout(1000)
        await g.screenshot(path=f'{T}/{pre}-{n}.png')
      await c.close()
    I=lambda n:f'file://{T}/{n}.png';lap=lambda n,w:f'<div class="fr" style="width:{w}px"><img src="{I("l-"+n)}"></div>'
    ph=lambda n,bg='#e4ebe7':f'<div class="fr p" style="background:{bg}"><div class="tm"><span>7:05</span><i></i></div><img src="{I("p-"+n)}"></div>'
    cap=lambda t,h:f'<div><h3>{t}</h3>{h}</div>'
    html=f'''<meta charset="utf-8"><style>{pic.FONT}*{{box-sizing:border-box;margin:0;padding:0}}body{{background:#fbfbf9;font-family:IS;color:#17402b}}.bd{{width:2280px;padding:68px 64px 56px}}h1{{font:800 130px/104px BG;font-stretch:75%;letter-spacing:-.04em}}.l{{font:500 28px/36px IS;color:#4a6455;margin:14px 0 44px}}h2{{font:800 76px/70px BG;font-stretch:75%;letter-spacing:-.035em;margin:78px 0 28px}}h3{{font:640 25px/32px IS;margin:0 0 14px}}.rw{{display:flex;gap:55px;align-items:flex-start;margin-top:40px}}.rw.s{{gap:32px}}.fr{{overflow:hidden;border-radius:12px;box-shadow:0 0 0 1px #17402b2e,0 14px 40px #17402b1f;flex:none}}.fr img{{display:block;width:100%}}.p{{width:390px;height:844px;border-radius:44px;box-shadow:0 0 0 7px #13241c,0 14px 40px #17402b33}}.tm{{height:44px;padding:0 28px;display:flex;justify-content:space-between;align-items:center;font:640 16px/1 IS}}.tm i{{width:24px;height:12px;border:1.6px solid;border-radius:4px}}.ex{{font:500 22px/30px IS;color:#4a6455;margin-top:60px}}</style><div class="bd"><h1>The mix</h1><p class="l">Your farm fills the page. What you press opens large.</p>
    <div class="rw" style="margin-top:0">{lap('today',1707)}{ph('today')}</div><div class="rw s">{cap('Press a job',lap('press',1060))}{cap('See the list',lap('list',1060))}</div>
    <h2>The Map, a bed opened</h2><div class="rw" style="margin-top:0">{lap('garden',1707)}{ph('garden')}</div><div class="rw s">{cap('Press October in the season',lap('oct',1060))}{cap('Harvest: the season opens',lap('harvest',1060))}</div>
    <p class="ex">Beds, crops, jobs and forecast are yours. What is late, picked, dry or ordered, and the temperatures, are examples.</p></div>'''
    open(f'{T}/b.html','w').write(html);g=await b.new_page(viewport={'width':2280,'height':1000},device_scale_factor=1.1);await g.goto(f'file://{T}/b.html');await g.wait_for_timeout(900);await g.screenshot(path=H+'/fresh-2-mix.png',full_page=True);await b.close()
asyncio.run(go())
