"""Before and now of the bar's lettering. before.html is round 9 as first sent."""
from playwright.sync_api import sync_playwright
import subprocess,re,json
from PIL import Image,ImageDraw,ImageFont
old=subprocess.run(['git','-C','/home/claude/slide','show','520c82b77360f022fc08b2e4677527ef44209f4f:docs/design/proposals/walk-slide/round-9/src.html'],capture_output=True,text=True,check=True).stdout
new=open('Walk - round 9.html').read(); a=new.index('const IMG=')+10; I=json.JSONDecoder().raw_decode(new[a:])[0]; font=re.search(r'src:url\((data:font[^)]*)\)',new).group(1)
open('/tmp/before.html','w').write(old.replace('@@FONT@@',font).replace('@@IMG@@',json.dumps(I)))
R=[('full','','Each word gets room for its own length, so the space around every word is the same. The letters are no longer squeezed.'),('full','S.look.full=1','The white pill takes the width of its word, so it never crowds the next one.'),('stem','S.look.full=3;S.mm=[12,14,13]','Millimeters are lighter than the words, so the word reads first.'),('signs','S.look.full=3;S.signs=["curl"]','Every bar on the walk has the same lettering. Only the chosen word is bolder.')]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=3,has_touch=True,is_mobile=True).new_page()
    for t,u in(('b','/tmp/before.html'),('a','/home/claude/w/r9/Walk - round 9.html')):
        pg.goto('file://'+u); pg.wait_for_timeout(1500); pg.evaluate("window.SpeechRecognition=undefined")
        for i,(k,st,_) in enumerate(R): pg.evaluate("([k,s])=>{S=NEW();eval(s);way='';at=idx(k);draw()}",[k,st]); pg.wait_for_timeout(650); pg.screenshot(path=f'/tmp/q{t}{i}.png')
F=lambda s,w:ImageFont.truetype(f'/tmp/is{w}.ttf',s); INK='#14291f'; SO='#3b4f44'; W=1240; BG='#eef3ec'; o=Image.new('RGB',(W,170+len(R)*690),BG); d=ImageDraw.Draw(o); d.text((50,44),'The words on the bar',font=F(58,600),fill=INK); y=160
def wrap(t,f,w):
    r=[];l=''
    for x in t.split():
        if d.textlength((l+' '+x).strip(),font=f)>w: r.append(l);l=x
        else: l=(l+' '+x).strip()
    return r+[l]
for i,(k,_,t) in enumerate(R):
    d.ellipse((50,y,100,y+50),fill='#c63f12'); d.text((75,y+25),str(i+1),font=F(28,600),fill='#fff',anchor='mm')
    for j,l in enumerate(wrap(t,F(32,400),1060)): d.text((120,y+5+j*42),l,font=F(32,400),fill=INK)
    for n,(q,w) in enumerate((('b','Before'),('a','Now'))):
        yy=y+100+n*270; d.text((50,yy+118),w,font=F(30,600),fill=INK if n else SO,anchor='lm'); m=Image.open(f'/tmp/q{q}{i}.png').convert('RGB').crop((24,1968,1146,2268)); m=m.resize((980,262),Image.LANCZOS); o.paste(m,(210,yy))
    y+=690
o.save('Walk round 9 - the words on the bar.png'); print(o.size)
