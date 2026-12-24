"""Second cut of Scout, the film to share. python3 cut.py shots 5 12.4 ... | film | times. Frames go to /tmp/cut."""
import sys,os,json,re,asyncio,subprocess,base64
H=os.path.dirname(os.path.abspath(__file__));LIB=H+'/../../'
sys.path.insert(0,LIB+'scout-guide-2')
import film as F2
from playwright.async_api import async_playwright
r=F2.r;FPS=60;B=F2.B;T='/tmp/cut';os.makedirs(T,exist_ok=True)
def page():
    css=''.join(r(p) for p in(B+'style.css',LIB+'home-page-3/page.css',LIB+'home-page-4/page.css',LIB+'scout-guide-2/guide.css',H+'/cut.css'));f4=r(LIB+'home-page-4/film.js')
    js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(LIB+'home-page-2/page.js')+r(LIB+'home-page-3/page.js')+r(LIB+'home-page-4/page.js')+re.split(r'\nconst FILM=',f4)[0]+'\nconst q='+re.search(r'\nconst q=(.*)',f4).group(1)+'\n'
    g=r(LIB+'scout-guide-2/guide.js');crest=re.search(r'const CREST=`.*?`;',g,re.S).group(0)
    fm=r(H+'/../farm.js').split('\nconst W_=')[0].replace('function farmSVG(){','function farmSVG(roof=1,vb="0 0 1180 700",sz="width:1180px;height:700px"){').replace("Object.entries(BLD).forEach(([n,[x,y,w,h]])=>{const gl","if(roof)Object.entries(BLD).forEach(([n,[x,y,w,h]])=>{const gl").replace('viewBox="0 0 1180 700" style="width:1180px;height:700px;display:block"','viewBox="${vb}" style="${sz};display:block"').replace("const rnd=(s=>()","const mkr=s=>()").replace("4294967296))(77);","4294967296);let rnd=mkr(77);").replace("{const o=[],P=","{rnd=mkr(77);const o=[],P=")
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{F2.face}{css}</style><body><script>const I={json.dumps(F2.pics)};{js}\n{crest}\n{fm}\nconst L=JSON.parse({json.dumps(json.dumps(lines()))});\n(()=>{{{r(H+"/cut.js")};Object.assign(window,{{draw,ready,CUT,IM,END,TK}})}})();document.body.innerHTML=CUT()</script>'
def lines():
    o={}
    for l in open(H+'/lines.txt'):
        if l.strip():k,t,d,e=l.split();o[k]=dict(t=float(t),d=float(d),e=e)
    return o
R=[800,478,236,146]
async def open_(p):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);x=await b.new_page(viewport={'width':1920,'height':1080});x.on('pageerror',lambda e:print('ERROR',e))
    for n,vb,sz,vp,ds in(('all','0 0 1180 700','width:1180px;height:700px',(1180,700),4),('in',' '.join(map(str,R)),'width:1652px;height:1022px',(1652,1022),2)):
        for rf in(1,0):
            f=f'{T}/{n}{rf}.jpg'
            if not os.path.exists(f):
                y=await b.new_page(viewport={'width':vp[0],'height':vp[1]},device_scale_factor=ds);await y.set_content(page());s=await y.evaluate(f'farmSVG({rf},"{vb}","{sz}")');await y.set_content('<body style="margin:0">'+s);await y.screenshot(path=f,type='jpeg',quality=93);await y.close()
    await x.set_content(page());await x.wait_for_timeout(500)
    for n in('all1','all0','in1','in0'):
        await x.evaluate('async([n,u])=>{IM[n]=await createImageBitmap(await (await fetch(u)).blob())}',[n,'data:image/jpeg;base64,'+base64.b64encode(open(f'{T}/{n}.jpg','rb').read()).decode()])
    await x.evaluate('ready()');await x.evaluate('draw(0)');return b,x
async def part(i,k):
    async with async_playwright() as p:
        b,g=await open_(p);n=int(round(await g.evaluate('END')*FPS));a,z=n*i//k,n*(i+1)//k
        f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','18','-preset','veryfast','-threads','1','-pix_fmt','yuv420p',f'{T}/p{i}.tmp.mp4'],stdin=subprocess.PIPE)
        for j in range(a,z):
            await g.evaluate(f'draw({j/FPS})');f.stdin.write(await g.screenshot(type='jpeg',quality=92))
        f.stdin.close();assert f.wait()==0;os.rename(f'{T}/p{i}.tmp.mp4',f'{T}/p{i}.mp4');await b.close()
async def main():
    m=sys.argv[1]
    if m=='part':return await part(int(sys.argv[2]),int(sys.argv[3]))
    if m=='film':
        k=3;P=[subprocess.Popen([sys.executable,H+'/cut.py','part',str(i),str(k)]) for i in range(k)];assert all([x.wait()==0 for x in P])
        open(T+'/l.txt','w').write(''.join(f"file '{T}/p{i}.mp4'\n" for i in range(k)));return subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',T+'/l.txt','-c','copy','-movflags','+faststart',T+'/silent.mp4'],check=True)
    async with async_playwright() as p:
        b,g=await open_(p)
        if m=='times':print(await g.evaluate('JSON.stringify({END,TK})'))
        for t in sys.argv[2:]:
            await g.evaluate(f'draw({t})');await g.screenshot(path=f'{T}/s_{float(t):06.2f}.jpg',type='jpeg',quality=90)
        await b.close()
if __name__=='__main__':asyncio.run(main())
