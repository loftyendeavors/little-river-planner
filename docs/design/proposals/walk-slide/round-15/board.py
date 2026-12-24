"""python3 board.py shotsdir: the one board, before beside after. Writes walk-r15-lean-and-lower.png and .webp here"""
import os,sys
from PIL import Image
from playwright.sync_api import sync_playwright
i=os.path.abspath(sys.argv[1]);H=os.path.dirname(os.path.abspath(__file__));R=os.path.abspath(H+'/../../../../..')
css=f"""@font-face{{font-family:IS;src:url(file://{R}/fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}*{{box-sizing:border-box;margin:0}}body{{width:2640px;background:#fbfbfa;color:#13241c;font:400 22px/30px IS;padding:64px 64px 72px;-webkit-font-smoothing:antialiased}}
h1{{font:600 64px/72px IS;letter-spacing:-.03em}}.lead{{font-size:28px;line-height:38px;color:#52645a;margin-top:8px}}h2{{font:600 40px/48px IS;letter-spacing:-.025em;margin:72px 0 20px}}
.r{{display:flex;gap:32px;align-items:flex-start}}.t{{font-weight:600;font-size:22px;line-height:30px;margin-bottom:12px}}.t.b{{color:#52645a;font-weight:500}}
figure{{position:relative;flex:none}}figure>div{{border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px #d3ded8}}figure img{{display:block;width:100%}}
.m{{position:absolute;width:32px;height:32px;border-radius:16px;background:#1d5fd0;color:#fff;font:600 18px/32px IS;text-align:center;box-shadow:0 0 0 3px #fff;font-style:normal;z-index:2}}
.n{{display:grid;grid-template-columns:repeat(4,1fr);gap:16px 48px;margin-top:28px}}.n p{{display:flex;gap:14px}}.n.one{{grid-template-columns:1fr;gap:18px;width:740px;margin-top:40px;font-size:26px;line-height:36px}}.n .m{{position:static;flex:none;box-shadow:none}}.ask{{margin-top:56px;background:#e8effb;border-radius:24px;padding:28px 32px;font-size:28px;line-height:38px}}.ask b{{font-weight:600}}"""
def fig(n,w,t,b=0,marks=()):
    k=w/(1707 if 'lap' in n else 390)
    return f'<figure style="width:{w}px"><p class="t{" b" if b else ""}">{t}</p><div><img src="file://{i}/{n}.png"></div>'+''.join(f'<i class="m" style="left:{x*k-16:.0f}px;top:{42+y*k-16:.0f}px">{m}</i>' for m,x,y in marks)+'</figure>'
notes=lambda *a:'<div class="n">'+''.join(f'<p><i class="m">{k}</i><span>{t}</span></p>' for k,t in a)+'</div>'
h='<h1>Lean and lower, and the stem wheel</h1><p class="lead">One row in House A, side on and to scale. One vine is drawn in ink, the rest stand back.</p>'
N1=notes((1,'Feet, vines, leaves and fruit are all at one scale.'),(2,'Left is before, right is after. The stem that comes down lies down, so both arrows are the same length.'),(3,'One press for the usual answer. Feet and rows are above it.'),(4,'Your own dates, and your rhythm once there are four. No reminder, never late.')).replace('class="n"','class="n one"')
h+='<h2>On the laptop</h2><div class="r"><div>'+fig('was-lap',773,'Before',1)+N1+'</div>'+fig('lap-ask',1707,'Now',0,[(1,60,190),(2,890,197),(3,1238,584),(4,1238,732)])+'</div>'
h+='<h2>On the phone</h2><div class="r">'+fig('was-ask',390,'Before',1)+fig('was-done',390,'Before, after Yes',1)+fig('ph-ask',390,'Now',0,[(5,0,792)])+fig('ph-done',390,'After Yes, the row comes down',0,[(6,0,630)])+fig('ph-change',390,'Another amount, or not every row',0,[(7,0,452)])+fig('ph-cuke',390,'Cucumbers, leaned the same way',0,[(8,0,560)])+'</div>'
h+=notes((5,'Yes is one press. It was two.'),(6,'It says when the next is likely, once it has seen four.'),(7,'Feet and rows on one page. The row follows the feet you press.'),(8,'House B gets its own vine, out of its bag.'))
h+='<h2>Stem size</h2><div class="r">'+fig('was-wheel',390,'Before',1)+fig('ph-wheel',390,'Now',0,[(9,0,560),(10,0,634),(11,0,718)])+fig('lap-wheel',1666,'Now, on the laptop',0,[(12,60,560)])+'</div>'
h+=notes((9,'Every stem carries its number, and they turn as one piece. That is the smoother movement.'),(10,'Where the size falls, from spindly to bullish.'),(11,'The three plants stay in sight.'),(12,'On the laptop all eleven sizes stand still. Press one.'))
h+='<p class="ask"><b>For you:</b> how high is the wire in House A? It is drawn at 7 ft.</p>'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');pg=b.new_page(viewport={'width':2640,'height':1000});f=f'{i}/board.html';open(f,'w').write(f'<meta charset="utf-8"><style>{css}</style>{h}');pg.goto('file://'+f);pg.wait_for_timeout(900);pg.screenshot(path=f'{i}/board.png',full_page=True);b.close()
im=Image.open(f'{i}/board.png').convert('RGB');o=H+'/walk-r15-lean-and-lower';im.save(o+'.webp',quality=90,method=6);im.save(o+'.png',optimize=True)
if os.path.getsize(o+'.png')>2.9e6: im.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(o+'.png',optimize=True)
print(im.size,os.path.getsize(o+'.png')//1024,os.path.getsize(o+'.webp')//1024)
