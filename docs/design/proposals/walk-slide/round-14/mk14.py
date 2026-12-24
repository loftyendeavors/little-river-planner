"""Round 14 of the walk: makes src.html from round 13's, one change at a time. python3 mk14.py"""
import os
H=os.path.dirname(os.path.abspath(__file__)); s=open(H+'/../round-13/src.html').read(); rd=lambda n:open(H+'/'+n).read()
def r(a,b,n=1):
    global s
    assert a in s,a[:100]; s=s.replace(a,b) if n==0 else s.replace(a,b,n)
def cut(a,b,new=''):
    """from a up to b"""
    global s
    i=s.index(a); j=s.index(b,i); s=s[:i]+new+s[j:]
r('<title>Walk, round 13</title>','<title>Walk, round 14</title>')
r('</style>',rd('round14.css')+'</style>')
# pages: by eye, where, quarter, wrenches, the wire and its how are gone
r("['stem','Stem','A'],['size','Stem by eye','A'],['spot','Where to measure','A'],['card','Card','A'],['coin','Quarter','A'],['wrench','Wrenches','A'],","['card','Card, once','A'],['wheel','Stem size','A'],['stem','The three','A'],")
r("['wire','The wire','A'],['lower','Lower: how','A'],","['lowered','Lowered?','A'],['rows','Which rows','A'],"); r("['rows','What was lowered','A'],","")
r("['wireB','The wire','B'],['lowerB','Lower: how','B'],","['loweredB','Lowered?','B'],['rowsB','Which rows','B'],")
r("wire:null,wireB:null,low:{rows:null,ft:1}","low:{yes:null,rows:null,ft:1},lowB:{yes:null,rows:null,ft:1},nocard:0")
r("A:['full','signs','stem','cherry','wire',","A:['full','signs','wheel','stem','cherry','lowered',"); r("B:['cuke','pepper','wireB',","B:['cuke','pepper','loweredB',")
r("size:'stem',spot:'size',card:'stem',coin:'card',wrench:'stem',lower:'wire',lowerB:'wireB',rows:'done',","card:'signs',rows:'lowered',rowsB:'loweredB',")
r("const skip=n=>(n==='signs'||n==='stem')&&(S.look.full??2)===2||","const skip=n=>(n==='signs'||n==='stem'||n==='wheel')&&(S.look.full??2)===2||n==='stem'&&!S.mm.every(Boolean)||")
r("if(n==='lower'||n==='lowerB')return to(BACK||SUB[n],'bwd');if(n==='rows')return to('done','bwd');if(n==='spot')return to('size','bwd');","if(n==='rows'||n==='rowsB')return to(SUB[n],'bwd');")
r("function prev(){const n=PAGES[at][0];","function prev(){const n=PAGES[at][0];if(n==='wheel'&&S.pl>0){S.pl--;return'wheel'}if(n==='stem')S.pl=2;")
r("function to(n,w='fwd'){","function to(n,w='fwd'){if(n==='wheel'&&w==='fwd'){S.pl=Math.max(0,S.mm.findIndex(v=>!v));if(!MMPX()&&!S.nocard)n='card'}")
r("to(st.n)","to(st.n)")
cut("function stem(){\n","const SUN=","")
cut("/* ---------- lean and lower ---------- */","/* ---------- outside: press only what is wrong","let P=null;\n"+rd('wheel.js')+rd('lower.js'))
# the job is not put on a list, and not asked for twice
r("const JOB=[['Lower the tomatoes','8 rows, 1 ft of twine each','houseA'],","const JOB=[")
r("n===3?'All done':`${n} of 3 done`","n===JOB.length?'All done':`${n} of ${JOB.length} done`"); r("n===3?'Nothing comes back.'","n===JOB.length?'Nothing comes back.'")
r("const ch=()=>{$('.chg')?.remove();if(!S.done.includes(0))return;const e=document.createElement('button');e.className='chg';e.innerHTML=`${lowText()}<u>Change</u>`;e.onclick=x=>{x.stopPropagation();to('rows')};$('[data-t=\"0\"]').after(e)};ch();",""); r("setTimeout(ch,0);","")
r("...(S.wire===2?[['houseA','Lower the tomatoes','At the wire. 8 rows']]:[]),",""); r("S.done.includes(1)?[]:[['mold'","S.done.includes(0)?[]:[['mold'"); r("S.done.includes(2)?[]:[['','Fix","S.done.includes(1)?[]:[['','Fix")
r("signs,stem,size,spot,card,coin,wrench,wire:()=>wire('A'),wireB:()=>wire('B'),lower:()=>lower('A'),lowerB:()=>lower('B'),rows,out,","signs,stem,wheel,card,lowered:()=>lowered('A'),loweredB:()=>lowered('B'),rows:()=>rows('A'),rowsB:()=>rows('B'),out,")
s=s.replace('@@SIZES@@',rd('stems/sizes.json')).replace('@@ROW@@',rd('row/parts.json'))
open(H+'/src.html','w').write(s); print(len(s))
