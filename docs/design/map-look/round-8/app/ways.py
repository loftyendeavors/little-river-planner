"""python3 app/ways.py: the four ways to answer the hand on one board, from the pictures in /tmp/v (w_<way>/a, b, c by app/hand.py, ps_<way> by app/passing.py). His question, December 24, 9:39 pm: "Consider if the glow is the right effect"."""
import asyncio,base64,io,os
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../'
def d(i,w):
    i=i.convert('RGB');i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS) if i.width!=w else i;b=io.BytesIO();i.save(b,'WEBP',quality=92);return f'<img width="{w}" src="data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()+'">'
W=[('glow','1','Glow','What you had. The whole farm goes dark for one small movement of the hand, and the light spills onto beds that are not in the group: look at Contessa and the open bed beside the Mochas.',''),
   ('frame','2','Line and tray','One fine line on the bed a press would pick. A lighter tray under the group, and under the same variety elsewhere. The farm keeps all its color. It says exactly which beds, and nothing flashes when the hand only crosses the farm.','My pick'),
   ('back','3','Step back','The farm goes dark, no light. Calmer than the glow, but the group is held together only by what is darker around it.',''),
   ('rest','4','Both','Line and tray at once; the farm steps back a little when the hand rests. The strongest answer, but the farm still changes every time you stop.','')]
def row(w,n,t,x,pk):
    a,b=[Image.open(f'/tmp/v/w_{w}/{k}.png') for k in 'ab'];p=Image.open(f'/tmp/v/ps_{w}.png');pw,ph=(p.width)//4,p.height//((14+3)//4);S=[p.crop(((i%4)*pw,(i//4)*ph,(i%4)*pw+pw-6,(i//4)*ph+ph-10)) for i in (5,7,9,11)]
    return f'<section class="{"pk" if pk else ""}"><h2><b>{n}</b>{t}{f"<em>{pk}</em>" if pk else ""}</h2><p>{x}</p><div class="r">{d(a.crop((18,174,2542,1329)),1470)}<div class="c">{d(a.crop((640,535,1400,832)),844)}{d(b.crop((1010,835,1770,1132)),844)}</div></div><div class="r s">{"".join(d(i,565) for i in S)}</div></section>'
async def m():
    f=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
    h=f'<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{f})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:56px 44px 20px;background:#eef2ef;color:#13241c;font:450 28px/40px IS}}h1{{font:680 58px/64px IS;letter-spacing:-.03em;margin-bottom:36px}}section{{margin-bottom:40px;padding:28px;border-radius:28px}}.pk{{background:#fff;box-shadow:0 0 0 4px #1f6b41}}h2{{font:660 42px/50px IS;letter-spacing:-.02em;display:flex;align-items:center;gap:18px}}h2 b{{width:52px;height:52px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 27px/52px IS;text-align:center;letter-spacing:0}}h2 em{{font:640 26px/44px IS;font-style:normal;background:#1f6b41;color:#fff;border-radius:99px;padding:0 20px;letter-spacing:0}}p{{margin:10px 0 20px;max-width:2000px}}.r{{display:flex;gap:22px;align-items:flex-start}}.c{{display:flex;flex-direction:column;gap:16px}}.s{{margin-top:18px;gap:21px}}img{{display:block;border-radius:14px}}</style><h1>Pointing at a bed: four ways. Under each, a hand crossing the beds</h1>'+''.join(row(*x) for x in W)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(h);await g.wait_for_timeout(700);await g.screenshot(path='/tmp/v/waysb.png',full_page=True);await b.close()
asyncio.run(m());i=Image.open('/tmp/v/waysb.png').convert('RGB');print(i.size);i.save(H+'/../4 Pointing at a bed - four ways.webp',quality=88,method=5);i.resize((1240,i.height//2),Image.LANCZOS).save('/tmp/v/wb.png')
