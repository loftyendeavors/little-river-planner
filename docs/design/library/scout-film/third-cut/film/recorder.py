"""Films a page by stepping its clock and its CSS motion 1/60 s at a time. A frame is kept only when it differs from the last one."""
import sys,os,json,shutil
sys.path.insert(0,'/tmp/real');sys.path.insert(0,os.path.dirname(__file__))
from rig import serve
STEP='''dt=>{for(const a of document.getAnimations()){try{if(a._t===undefined){if(a.playState==='finished'){a._t=1e12}else{a.pause();a._t=0}}a._t+=dt;const e=a.effect.getComputedTiming().endTime;if(a._t>=e&&isFinite(e))a.finish();else a.currentTime=a._t}catch(e){}}}'''
class Rec:
    def __init__(s,name,p,t0,clip=None):
        s.n=name;s.p=p;s.t=t0;s.k=0;s.F=[];s.E=[];s.last=None;s.clip=clip;s.d=f'/tmp/film/clips/{name}';shutil.rmtree(s.d,ignore_errors=True);os.makedirs(s.d);s.ms=0
    def snap(s):
        b=s.p.screenshot(type='jpeg',quality=93,animations='allow',caret='hide',**({'clip':s.clip} if s.clip else {}))
        if b!=s.last:
            f=f'{len(s.F):05d}.jpg';open(f'{s.d}/{f}','wb').write(b);s.F.append((round(s.t,4),f));s.last=b
    def step(s,shoot=True):
        a=s.ms;s.ms+=1000/60;s.p.clock.run_for(int(s.ms)-int(a));s.p.evaluate(STEP,1000/60);s.t+=1/60
        if shoot:s.snap()
    def live(s,t):
        """every frame until film time t"""
        while s.t<t-1e-6:s.step()
    def hold(s,t):
        """nothing moves until t: the clock goes on, one picture stands"""
        s.live(min(t,s.t+.05))
        if t>s.t:s.p.clock.run_for(int((t-s.t)*1000));s.p.evaluate(STEP,(t-s.t)*1000);s.t=t
    def to(s,t,live=.75):
        """film for a while after a press, then stand still"""
        s.live(min(t,s.t+live));s.hold(t)
    def box(s,l):
        b=l.bounding_box();o=s.clip or {'x':0,'y':0};return b['x']+b['width']/2,b['y']+b['height']/2
    def press(s,l,t,dx=0,dy=0,tap=True):
        """the finger lands at film time t"""
        s.to(t);x,y=s.box(l);x+=dx;y+=dy;o=s.clip or {'x':0,'y':0};s.E.append((round(s.t,3),x-o['x'],y-o['y']))
        (s.p.touchscreen.tap if tap else s.p.mouse.click)(x,y)
    def save(s,**k):
        json.dump(dict(frames=s.F,events=s.E,end=s.t,**k),open(f'{s.d}/clip.json','w'));print(s.n,len(s.F),'frames to',round(s.t,2),getattr(s.p,'errs',''),flush=True)
def off(p,s=2.0):
    """before filming: let the page settle and stop its clock"""
    for _ in range(int(s/.5)):p.clock.run_for(500);p.wait_for_timeout(110)
    p.evaluate("()=>document.getAnimations().forEach(a=>{try{a.finish()}catch(e){}})")
