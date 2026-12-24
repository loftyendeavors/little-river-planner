"""python3 build11.py : one self-contained page, /tmp/succ-out/succ-r11-4-press-it.html"""
import re,os,base64,json
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
crops=json.loads(r('crops.json'))
for c in crops['crops'].values():c.pop('t') if not c.get('t') else None
used=['goldstar','fennel','deltastar','caraflex','chameleon','dragon','zinnia','cosmos','donato','kohlrabi','snap','salanova','renee','hakurei','nabai','pinkbutton','strawflower','sunny']
P={k:'data:image/webp;base64,'+base64.b64encode(open(f'ph/{k}.webp','rb').read()).decode() for k in used}
kit0=r('kit0.js').replace('src="ph/${k}.webp"','src="${PH9[k]}" alt=""')
look=json.dumps(json.load(open('farmlook.json'))) if os.path.exists('farmlook.json') else '{}'
js='\n'.join(['const PH9='+json.dumps(P)+';window.FARMLOOK='+look+';const CROPS='+json.dumps(crops,separators=(',',':'),ensure_ascii=False)+';',kit0,r('parts11.js'),r('engine11.js').split("if(typeof module")[0],r('beds11.js'),r('app11.js'),r('phone11.js'),r('act11.js')])
css='\n'.join([face,r('base.css'),r('sys.css'),r('s11.css')])
h=f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Successions</title><style>{css}\nhtml,body{{margin:0;height:100%;background:#e4ebe7;overflow:hidden}}</style></head><body><div id="app"></div><script>{js}\ndocument.fonts.load("600 13px IS").then(boot)</script></body></html>'
os.makedirs('/tmp/succ-out',exist_ok=True);open('/tmp/succ-out/succ-r11-4-press-it.html','w',encoding='utf8').write(h);print(len(h)//1024,'KB')
