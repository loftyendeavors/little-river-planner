"""python3 boards.py shotsdir outdir name"""
import os,sys
from playwright.sync_api import sync_playwright
i,o=map(os.path.abspath,sys.argv[1:3]);H=os.path.dirname(os.path.abspath(__file__));R=os.path.abspath(H+'/../../../../..')
css=f"""@font-face{{font-family:IS;src:url(file://{R}/fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700;font-stretch:75% 100%}}*{{box-sizing:border-box;margin:0}}body{{width:2600px;background:#e4ebe7;color:#13241c;font:400 34px/44px IS;padding:72px 80px 76px}}h1{{font-size:84px;line-height:92px;font-weight:600;letter-spacing:-.03em}}.sub{{color:#52645a;margin:10px 0 46px;font-size:40px;line-height:50px}}.g{{display:grid;gap:56px 44px;align-items:start}}.g4{{grid-template-columns:repeat(4,1fr)}}.ph{{overflow:hidden;border-radius:62px;box-shadow:0 3px 6px #14291f1f,0 30px 60px -30px #14291f59}}.ph img{{display:block;width:100%}}.c{{padding:24px 12px 0;text-align:center;font-size:38px;line-height:46px;font-weight:600;letter-spacing:-.01em}}"""
ph=lambda f,t:f'<div><div class="ph"><img src="file://{i}/{f}.png"></div><p class="c">{t}</p></div>'
P={'walk-r14-1-stem':'<h1>Stem size, one wheel</h1><p class="sub">Hold your stem beside the phone. Slide until they match.</p><div class="g g4">'+ph('wheel.slide','Slide, or press a stem')+ph('wheel.set','It settles on a size')+ph('stem','The middle of three plants')+ph('card','Once, to set the true size')+'</div>'}
if __name__=='__main__':
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome');pg=b.new_page(viewport={'width':2600,'height':1000})
        for n in sys.argv[3:] or P:
            f=f'{i}/{n}.html';open(f,'w').write(f'<meta charset="utf-8"><style>{css}</style>{P[n]}');pg.goto('file://'+f);pg.wait_for_timeout(900);print(n,pg.evaluate("document.documentElement.scrollHeight"));pg.screenshot(path=f'{o}/{n}.png',full_page=True)
        b.close()
