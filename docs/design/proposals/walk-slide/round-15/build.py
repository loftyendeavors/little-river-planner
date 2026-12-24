"""Makes the page to press, one file: python3 build.py out.html. #lower is lean and lower, #wheel is the stem wheel; phone or laptop by the window's width."""
import base64,json,os,sys
H=os.path.dirname(os.path.abspath(__file__));R=os.path.abspath(H+'/../../../../..');r=lambda n:open(f'{H}/{n}').read()
b=lambda p,m='image/webp':f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
P={f'{k}{m}':b(f'{H}/../round-14/stems/{k}{m:02d}.webp') for m in range(6,17) for k in 'ws'}
h=f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lean and lower, stem size</title><style>@font-face{{font-family:IS;src:url({b(R+'/fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')});font-weight:400 700}}{r('app.css')}{r('row.css')}</style><body><div id="app"></div><script>const CREST={json.dumps(r('crest.svg.txt'))},SZ={open(H+'/../round-14/stems/sizes.json').read()},PIC={json.dumps(P)};
{r('row.js')}
{r('app.js')}</script></body></html>"""
o=sys.argv[1];open(o,'w').write(h);print(o,len(h)//1024,'KB')
