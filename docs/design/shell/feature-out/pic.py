"""python3 pic.py [scale]: draws feature-out.js as feature-out.png and .webp. Run through: flock /tmp/chrome.lock. Beds and drawing code: ../../proposals/walk-slide/round-16-bed-finder; ground: ../../map-look/round-3/src; Today: ../../today-widgets/round-4."""
import sys,os,asyncio,importlib.util
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..');F=D+'/proposals/walk-slide/round-16-bed-finder'
s=importlib.util.spec_from_file_location('f',F+'/pic.py');f=importlib.util.module_from_spec(s);s.loader.exec_module(f)
r=f.r;T=D+'/today-widgets/round-4/';L=D+'/map-look/round-3/src/'
board=r(T+'board.js').split("const B='../round-4/pics/'")[0]
css=r(T+'today.css')+r(F+'/look.css')+r(H+'/look.css')
js=(r(L+'woods.js')+r(L+'land.js')+r(H+'/farms.js'),r(T+'widgets.js')+board+r(H+'/feature-out.js'))
if __name__=='__main__':asyncio.run(f.shot(f.page(css,js,H),H,'feature-out',float(sys.argv[1]) if len(sys.argv)>1 else 1))
