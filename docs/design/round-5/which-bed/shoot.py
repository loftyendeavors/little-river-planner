"""python3 shoot.py: puts find.js on the Map as it stands in ../../map-look/round-8 ("Which bed - press it.html", nothing changed there) and takes laptop.png, laptop-2.png, phone.png, -2, -3."""
import asyncio,os,base64,io
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=H+'/../../';M=D+'map-look/round-8/The Map - press it.html'
src=os.environ.get('THRIPS') or D+'library/rating-board-2/pictures/thrips.webp'
i=Image.open(src).convert('RGB');s=min(i.size);i=i.crop(((i.width-s)//2,(i.height-s)//2,(i.width+s)//2,(i.height+s)//2)).resize((144,144),Image.LANCZOS);b=io.BytesIO();i.save(b,'WEBP',quality=86)
h=open(M,encoding='utf8').read().replace('</body>','<script>const THRIPS="data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()+'";\n'+open(H+'/find.js',encoding='utf8').read().replace('</','<\\/')+'</script></body>')
O=H+'/Which bed - press it.html';open(O,'w',encoding='utf8').write(h)
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for f,w,hh,js in (('laptop',1707,842,"FIND.hover('b9',2)"),('laptop-2',1707,842,"FIND.press('b9',2)"),('phone',390,844,"FIND.open('b9')"),('phone-2',390,844,"FIND.press('b9',2)")):
            g=await b.new_page(viewport={'width':w,'height':hh},device_scale_factor=2,has_touch=w<700);g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+O);await g.wait_for_function('window.found',timeout=60000);await g.wait_for_timeout(600);await g.evaluate(js);await g.wait_for_timeout(500);await g.screenshot(path=f'{H}/{f}.png');print(f);await g.close()
        await b.close()
asyncio.run(m())
