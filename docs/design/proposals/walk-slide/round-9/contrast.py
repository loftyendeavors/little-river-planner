"""Contrast of every word against what is really behind it, read off the picture; and again with sun washing the screen."""
from PIL import Image
import numpy as np
def L(c): c=np.asarray(c,float)/255; c=np.where(c<=.03928,c/12.92,((c+.055)/1.055)**2.4); return float(c@[.2126,.7152,.0722])
def cr(a,b,v=0): x,y=L(a)+v,L(b)+v; x,y=max(x,y),min(x,y); return (x+.05)/(y+.05)
def look(f,boxes,tag):
    a=np.asarray(Image.open(f).convert('RGB')); 
    for n,(x0,y0,x1,y1) in boxes.items():
        p=a[y0*2:y1*2,x0*2:x1*2].reshape(-1,3); l=np.array([L(c) for c in p[::7]]); q=p[::7]; dark=np.median(q[l<=np.percentile(l,2.5)],0); bg=np.median(q[l>=np.percentile(l,60)],0)
        print(f'{tag:5}{n:26} {cr(dark,bg):5.1f}   in sun {cr(dark,bg,.35):4.1f}', dark.astype(int),bg.astype(int))
old='../shots/o390844-full.png'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); B={}
    for tag,u in(('old','file:///home/claude/w/old/round8.html'),('new','file:///home/claude/w/r9/Walk - round 9.html')):
        pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.goto(u); pg.wait_for_timeout(1000)
        pg.evaluate("S.look=3;at=0;draw()" if tag=='old' else "S.look.full=3;at=idx('full');way='';draw()"); pg.wait_for_timeout(700); pg.screenshot(path=f'../shots/c-{tag}.png')
        r=pg.evaluate("""()=>{const o={},g=(n,e)=>{const r=document.createRange();r.selectNodeContents(e);const q=r.getBoundingClientRect();o[n]=[q.left,q.top,q.right,q.bottom].map(Math.round)};g('question',document.querySelector('.tx small'));g('line under the answer',document.querySelector('.tx p'));document.querySelectorAll('.rail>.lb>span').forEach(e=>{if(e.textContent!=='Lush')g('bar: '+e.textContent,e)});g('house, top',document.querySelector('.wh i'));return o}""")
        look(f'../shots/c-{tag}.png',r,tag)
        print(tag,{k:[round(x) for x in v] for k,v in pg.evaluate("(()=>{const o={};for(const s of ['.tx small','.tx p','.rail>.lb>span'])o[s]=[parseFloat(getComputedStyle(document.querySelector(s)).fontSize)];return o})()").items()})
