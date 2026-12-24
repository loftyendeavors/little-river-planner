"""python3 build.py: makes press.html, one file with its pictures inside."""
import os,re,base64,json,io
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)))
from pic import css,js,where
src=js([])+'\n{'+open('app.js',encoding='utf8').read()+'}';W=where()
names={k for k in W if re.search(r"['\"]"+re.escape(k)+r"['\"]",src.split('const DAY=',1)[1])}
def data(f):
    i=Image.open(f)
    if i.width>1400:b=io.BytesIO();i.convert('RGB').resize((1390,int(i.height*1390/i.width))).save(b,'WEBP',quality=80);return b.getvalue()
    return open(f,'rb').read()
imgs={k:'data:image/webp;base64,'+base64.b64encode(data(W[k])).decode() for k in names}
opt=lambda n,l,a:f'<select name="{n}" aria-label="{l}">'+''.join(f'<option value="{v}">{t}</option>' for v,t in a)+'</select>'
top='<div class="try"><b>Try it</b>'+opt('day','Day',[('J','July 8'),('O','October 11'),('W','January 11'),('A','April 12')])+opt('farm','Farm',[('full','Your farm'),('alarm','With an alarm'),('small','A smaller farm')])+opt('dev','Device',[('l','Laptop'),('p','Phone')])+'</div>'
code=re.sub(r'const WHERE=\{.*?\},IMG2=k=>\(window\.IMGS&&IMGS\[k\]\)\|\|WHERE\[k\];','const IMG2=k=>IMGS[k]||"";',src,count=1,flags=re.S)
open('press.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Today, with its widgets</title><style>{css()}</style><body class="live">{top}<div id="app"></div><div id="live" aria-live="polite" style="position:absolute;width:1px;height:1px;overflow:hidden"></div><script>window.IMGS={json.dumps(imgs)};if(innerWidth<700)document.querySelector("[name=dev]").remove();</script><script>{{{code}}}</script></body></html>')
print(len(imgs),'pictures',os.path.getsize('press.html')//1024,'KB')
