"""Puts the page together: type and frame from today-widgets, the bed as kept in map-look/round-4/step-1-round-9, the working out of round 11."""
import os,re,importlib.util
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')
r=lambda f:open(f,encoding='utf8').read()
def parts():
    s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1);css=p1.css();js=p1.js([]);os.chdir(H)
    b=D+'/map-look/round-4/step-1-round-9/'
    kt="const KT=(()=>{"+js+r"""
return{ico,CR,nb,PH,bar:b6('Plan','',B6.map(g=>[g[0]]),{late:0,loose:1}).replace('Houses &amp; fields','Houses &amp; Fields').replace(/<span class="ac">(<svg(?:(?!<svg).)*?<\/svg>)Undo<\/span>/,'<button class="ac" data-a="undo">$1Undo</button>')}})();"""
    bd='const BD=(()=>{'+''.join(r(b+f)+'\n' for f in('plan.js','photos.js','icons.js','bed.js'))+'return{PLAN,PHOTO,bed,soil,load,IMG}})();'
    lo='\n'.join([r(H+'/farm.js'),re.sub(r"(?m)^if\(typeof module.*$",'',r(D+'/successions/round-11/engine11.js')),re.sub(r"(?m)^if\(typeof module.*$",'',r(H+'/logic.js'))])
    return css+r(D+'/today-widgets/round-4/today.css')+r(H+'/succ.css'),kt+'\n'+bd+'\n'+lo+'\n'+r(H+'/app.js')
def html(body,run,css2=''):
    c,j=parts();return f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Successions</title><style>{c}{css2}</style><body>{body}<script>{j}\nPromise.all([400,500,600,700].map(w=>document.fonts.load(w+" 16px IS"))).then(()=>BD.load()).then(()=>{{{run}\nwindow.ok=1}})</script>'
