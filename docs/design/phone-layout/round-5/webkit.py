"""Presses the main jobs through in WebKit, Safari's engine (WebKitGTK, not Safari itself, and no real phone). Needs webkit2gtk-driver, xvfb and selenium.
xvfb-run -a python3 webkit.py <out folder>"""
import sys,os,time,threading,http.server
from selenium import webdriver
from selenium.webdriver.webkitgtk.options import Options
from selenium.webdriver.webkitgtk.service import Service
O=sys.argv[1];os.makedirs(O,exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory='.',**k)
    def log_message(s,*a): pass
    def do_GET(s):
        if s.path=='/f':
            b=b'<!doctype html><body style="margin:0;background:#888"><iframe id=f src="/Phone-layout-round-5.html" style="width:390px;height:716px;border:0;display:block"></iframe>';s.send_response(200);s.send_header('Content-Type','text/html');s.end_headers();s.wfile.write(b)
        else: super().do_GET()
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),Q);threading.Thread(target=srv.serve_forever,daemon=True).start()
o=Options();o.binary_location='/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';o.add_argument('--automation')
d=webdriver.WebKitGTK(options=o,service=Service('/usr/bin/WebKitWebDriver'))
try:
    d.set_window_size(900,820);d.get(f'http://127.0.0.1:{srv.server_port}/f');time.sleep(1.5);print(d.execute_script('return navigator.userAgent'))
    d.switch_to.frame('f');J=d.execute_script;J("window.ERR=[];addEventListener('error',e=>ERR.push(e.message))")
    print('frame',J('return [innerWidth,innerHeight,$(".phone").clientHeight]'))
    click=lambda q,n=0:J("const e=document.querySelectorAll(arguments[0])[arguments[1]];e.scrollIntoView({block:'center'});e.click()",q,n)
    CHECK=open('test.py').read().split("CHECK='''")[1].split("'''")[0]
    for k in J('return Object.keys(J)'):
        J(f"window.STILL=true;jump('{k}')");time.sleep(.25);r=J('return ('+CHECK+')()')
        if r: print('  ',k,r)
        d.switch_to.default_content();d.save_screenshot(f'{O}/w-{k}.png');d.switch_to.frame('f')
    J("jump('today1')");click('.job .tick');print('tick',J('return [...st.done]'))
    J("jump('today1')");click('.trio button');[click('[aria-label=Raise]') for _ in range(4)];print('set point',J('return spOf("a").day'));click('.send .ink');time.sleep(1.5);print('sent',J('return H.a.set'))
    J("jump('harvest')");J("const e=$('[data-row=\"0\"] .box');e.focus();e.value='84';e.dispatchEvent(new Event('change',{bubbles:true}))");print('pick',J('return [JSON.stringify(st.picks),$("[data-row=\'0\'] .d").textContent]'))
    J("hop(1)");time.sleep(.3);print('switch sticks at',J("return [$('.jump').getBoundingClientRect().top,$('.phone').getBoundingClientRect().top,$('.jump .on').textContent]"))
    J("jump('zones')");click('.zone .run',4);time.sleep(1.4);print('running',J('return ZONES[st.zone][0]+" "+st.zp'))
    J("jump('garden')");click('.under .row',2);print('bed',J('return st.bed'));click('[aria-label="Next bed"]');print('next bed',J('return st.bed'))
    # the walk: House A from Today to its end, every key pressed as a press on the page
    J("jump('mon1');window.STILL=false");click('.go2');n=1;seen=[]
    while not J("return $('#walk').hidden") and n<40:
        time.sleep(.4);seen.append(J('return Walk.pg'))
        if J("return document.querySelector('#walk [data-next]').disabled"): click('#walk .w-an button, #walk .w-r',1);n+=1;time.sleep(.1)
        click('#walk [data-next]');n+=1;time.sleep(.2)
    print('House A walked in',n,seen,'then on',J('return st.tab+": "+document.querySelector(".go2").textContent'))
    J("jump('wlook')");time.sleep(.5);click('[data-w]',3);time.sleep(.5);print('plant drawn',J("const c=document.querySelector('#walk canvas'),g=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<g.length;i+=4001)n+=g[i]>0;return [c.width,n]"),J("return document.querySelector('.w-say b').textContent"))
    print('script errors',J('return ERR'))
finally: d.quit();srv.shutdown()
