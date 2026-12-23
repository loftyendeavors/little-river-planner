from playwright.sync_api import sync_playwright
from PIL import Image
import sys
P=[('full','S.look.full=3'),('full','S.look.full=1'),('mid','S.mid=1'),('stem','S.look.full=3;S.mm=[12,14,13]'),('signs','S.look.full=3;S.signs=["curl"]'),('open','S.open=2'),('cuke','S.look.cuke=0'),('week','S.done=[0];S.found=[0];S.spot="Bed 2, 10 ft from the south door"'),('leak','S.leak=1'),('where','S.at=[{b:2,f:.2}]')]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('file:///home/claude/w/r9/Walk - round 10.html'); pg.wait_for_timeout(1500); pg.evaluate("window.SpeechRecognition=undefined")
    for L in(1,2,3):
        for i,(k,st) in enumerate(P): pg.evaluate("([L,k,s])=>{S=NEW();eval(s);LOOK=L;way='';at=idx(k);draw()}",[L,k,st]); pg.wait_for_timeout(600); pg.screenshot(path=f'/tmp/L{L}{i}.png')
o=Image.new('RGB',(5*400,3*430),'#777')
for L in(1,2,3):
    for i in range(5): o.paste(Image.open(f'/tmp/L{L}{i}.png').convert('RGB').crop((0,860,780,1688)).resize((392,416),Image.LANCZOS),(i*400,(L-1)*430))
o.save('/tmp/z.png')
