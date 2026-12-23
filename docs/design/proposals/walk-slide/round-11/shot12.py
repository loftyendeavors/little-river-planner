import os
from playwright.sync_api import sync_playwright
P={'full':'S.look.full=3','signs':'S.look.full=3;S.signs=["curl"]','stem':'S.look.full=3;S.mm=[12,14,13]','cherry':'S.look.cherry=2','mid':'S.mid=1','soil':'S.soil=1','open':'S.open=2','pest':'','much':'S.much=1','where':'S.at=[{b:2,f:.2}]','fresh':'','done':'S.done=[0]','worked':'','move':'','week':'S.done=[0];S.found=[0];S.spot="Bed 2, 10 ft from the south door"','cuke':'S.look.cuke=2','pepper':'','leak':'S.leak=1','leakat':'','moveB':''}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for f,t,ks in (('Walk - round 11.html','Q',list(P)),('Walk - round 10.html','B',['full','mid','stem'])):
        pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file://'+os.path.abspath(f)); pg.wait_for_timeout(1500); pg.evaluate("window.SpeechRecognition=undefined")
        for k in ks: pg.evaluate("([k,s,l])=>{S=NEW();eval(s);if(l)LOOK=1;way='';at=idx(k);draw()}",[k,P[k],t=='B']); pg.wait_for_timeout(900); pg.screenshot(path=f'/tmp/{t}_{k}.png')
