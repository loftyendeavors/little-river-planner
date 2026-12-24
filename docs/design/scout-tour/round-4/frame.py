"""The pages the boards stand on, read from the rounds that hold them, so they can't drift: Today from today-widgets/round-4, Harvest from chef-and-orders/round-3-harvest."""
import os,re,importlib.util
D=os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../..')
r=lambda f:open(f,encoding='utf8').read()
def today(css='',js=''):
    "Today's page as one document. It must lie in today-widgets/round-1's reach: <base> does that."
    cwd=os.getcwd()
    s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)
    W=D+'/today-widgets/round-4/'
    pages=r(W+'board.js').split("const B='../round-4/pics/'")[0]
    c=p1.css()+r(W+'today.css')+css;j=p1.js([])+'\n{'+r(W+'widgets.js')+pages+'\n{'+js+'}}'
    os.chdir(cwd)
    return f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/today-widgets/round-1/"><style>{c}</style><body><script>{{{j}}}</script>'
def harvest(css='',js=''):
    H=D+'/chef-and-orders/round-3-harvest/';R=D+'/chef-and-orders/round-2/'
    face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(D+'/library/rating-board-1/UI-rating-board-1.html')).group(0)
    c='\n'.join(r(f) for f in [R+'base.css',R+'sys.css',R+'grow.css',R+'r2.css',H+'look.css'])+css
    k='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js'])
    return f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{H}"><style>{face}\n{c}</style><body><script>{{{k}\n(()=>{{{r(R+"r2.js")}\nWORDS.length=0;WORDS.push("Today","Plan","Nursery","Houses & Fields","Harvest","Crops");{r(H+"gardens.js")}{r(H+"page.js")}\n{js}}})()}}</script>'
