"""Every phone on the boards, before (round 11's page) and now. python3 shots.py round11.html round12.html outdir"""
import os,sys
from playwright.sync_api import sync_playwright
a,n,o=sys.argv[1:4]
D='S.look.full=3;S.done=[0];S.found=[0];S.open=2;S.spot="Bed 2, 10 ft from the south door";S.place=[{p:0,at:[{b:2,f:.2}]}];'
B={'where':'S.at=[{b:2,f:.2}]','soil':'S.soil=1','done':'S.done=[0]','pest':'','leak':'S.leak=1','stem':'S.look.full=3;S.mm=[12,14,13]','fresh':'','much':'S.much=1'}
N={**B,'home':'','lab':'S.lab=0','ways':'S.look.full=3','photo':'S.shots=1','add':D+"S.say='Fix the clip on the back vent'",'endA':D,'one':'S.pest=0','figs':'S.fig=[2.8,3.5,5]'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for f,t,P in ((a,'was',B),(n,'now',N)):
        pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file://'+os.path.abspath(f)); pg.wait_for_timeout(1500); pg.evaluate("window.SpeechRecognition=undefined")
        for k,s in P.items(): pg.evaluate("([k,s])=>{S=NEW();eval(s);way='';at=idx(k);draw()}",[k,s]); pg.wait_for_timeout(900); pg.screenshot(path=f'{o}/{t}_{k}.png',clip={'x':0,'y':36,'width':390,'height':808})
    b.close()
