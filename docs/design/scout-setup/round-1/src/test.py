"""python3 test.py [folder]: presses the page through, laptop and phone, and checks its days and seed against the planner's own engine."""
import sys,os,json,subprocess
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));ok=bad=0
def t(n,c,x=''):
    global ok,bad
    if c:ok+=1
    else:bad+=1;print('NO  ',n,x)
IDS=['lettuce_head','carrot','kale','tomato_cherry','basil','pepper','bean_bush','radish','cucumber','potato','onion','eggplant','zinnia','winter_squash','celery','stock']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def page(dev,w=None,h=None,**k):
        g=b.new_page(viewport={'width':w or(1731 if dev=='l' else 760),'height':h or 918},**k);g.err=[];g.on('pageerror',lambda e:g.err.append(str(e)));g.goto('file://'+D+'/../scout-setup-3-press-it.html#'+dev);g.wait_for_function('window.ready');return g
    k=lambda g,a:(g.locator(f'.app [data-a="{a}"]:visible').last.click(),g.wait_for_timeout(330))
    S=lambda g,e:g.evaluate('(()=>{const S=T.S;return '+e+'})()')
    SEE="""()=>{const out=[],a=document.querySelector('.app').getBoundingClientRect(),z=a.width/document.querySelector('.app').offsetWidth,ph=document.querySelector('.app.p');
      document.querySelectorAll('.app button,.app input,.app h1,.app h3,.app p,.app small,.app b').forEach(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||e.closest('.out')||e.closest('[inert]')||c.visibility=='hidden'||e.closest('.scl')||e.closest('.tod'))return;
      const mid=e.closest('.mid');if(r.left<a.left-1||r.right>a.right+1||r.bottom>a.bottom+1&&!(mid&&mid.scrollHeight>mid.clientHeight+1&&mid.getBoundingClientRect().bottom<=a.bottom))out.push('outside: '+(e.dataset.a||e.textContent).slice(0,30));if(e.textContent.trim()&&parseFloat(c.fontSize)<13)out.push('small word '+e.textContent.slice(0,20));
      if(ph&&e.tagName=='BUTTON'&&(r.width/z<47.5||r.height/z<47.5))out.push('small key '+e.dataset.a+' '+Math.round(r.width/z)+'x'+Math.round(r.height/z));if(e.scrollWidth>e.clientWidth+1&&e.clientWidth&&e.tagName!='INPUT'&&c.display!='inline')out.push('cut: '+(e.dataset.a||e.textContent).slice(0,30))});return out}"""
    # 1. the days, against the engine
    g=page('l')
    for kind,fl,ff,a,z in(('field','05-12','10-04',131,276),('field','04-20','10-28',109,300),('field','06-01','09-20',151,262),('tunnel','05-12','10-04',131,276),('tunnel','04-20','10-28',109,300),('greenhouse','05-12','10-04',131,276)):
        E=json.loads(subprocess.run(['node','crops.cjs','../../../../..',kind,fl,ff,*IDS],capture_output=True,text=True,cwd=D).stdout)
        P=g.evaluate(f"(()=>{{Object.assign(T.S,{{kind:'{kind}',fl:{a},ff:{z}}});return {json.dumps(IDS)}.map(i=>({{...T.days(i),n:T.seeds(i,1)}}))}})()")
        for i,e,q in zip(IDS,E,P):
            t(f'{kind} {fl} {i} in and first pick',(e['f'],e['a'])==(q['f'],q['a']),(e,q));t(f'{kind} {fl} {i} sowing',e['s'] is None or e['s']==q['s'],(e,q));t(f'{kind} {fl} {i} last pick',e['z']==q['z'],(e,q))
            t(f'{kind} {fl} {i} seed',(e['seeds'] or e['plants'])==q['n'],(e,q))
    g.close()
    for dev in 'lp':
        # 2. the shortest way, by mouse
        g=page(dev);see=[]
        def look(n):
            g.wait_for_timeout(700);x=g.evaluate(SEE);t(f'{dev} {n}: nothing cut, small or outside',not x,x)
        look('welcome');k(g,'start');look('place');g.fill('[data-k=addr]','40 Hollow Oak Road, Millbrook');k(g,'find');look('name');t(dev+' name worked out',g.input_value('.lyr:not(.out) [data-k=name]')=='Hollow Oak Farm')
        for a,n in(('keepname','frosts'),('keepfrost','ground'),('keepground','garden'),('keepgarden','crops'),('six','plan'),('plant','today')):k(g,a);look(n)
        c=g.evaluate('T.count()');t(dev+' 8 presses, 1 typed',c=={'press':8,'typed':1},c);t(dev+' first job shown','Order your seed' in g.inner_text('.tod'))
        for i in g.evaluate('T.S.crops'):k(g,'got:'+i)
        t(dev+' next job','Sow peppers' in g.inner_text('.tod'),g.inner_text('.tod')[:120])
        n=0
        while g.evaluate('T.S.id')!='place' and n<40:g.evaluate("document.querySelector('.app [data-a=undo]').click()");n+=1
        t(dev+' Undo goes all the way back',n<40 and S(g,'!S.planted&&!S.found'),n);t(dev+' no errors',not g.err,g.err);g.close()
        # 3. no typing at all: where I am, then said
        g=page(dev);k(g,'start');k(g,'mic');g.wait_for_function("T.S.id=='found'",timeout=5000);k(g,'keepname')
        def said(want):
            k(g,'mic');g.wait_for_timeout(2600);t(f'{dev} said: {want}',S(g,want),S(g,'[S.id,S.fl,S.n,S.w,S.l,S.crops.join(),S.beds]'))
        said('S.fl==139');k(g,'keepfrost')
        if dev=='l':said('S.gk=="sketch"');k(g,'gk:air')
        k(g,'keepground');said('S.n==10&&S.w==30&&S.l==60');k(g,'keepgarden');said('S.crops.join()=="lettuce_head,kale,carrot,tomato_cherry"');k(g,'six')
        if dev=='l':said('S.beds.tomato_cherry==3')
        k(g,'plant');t(dev+' said, to the first job','Order your seed' in g.inner_text('.tod'))
        t(dev+' nothing typed',g.evaluate('T.count().typed')==0,g.evaluate('T.count()'));t(dev+' no errors, said',not g.err,g.err);g.close()
        # 4. everything refused, everything one's own, typed straight into the key
        g=page(dev);k(g,'start');k(g,'here');t(dev+' no name guessed from a place',g.input_value('.lyr:not(.out) [data-k=name]')=='');g.fill('.lyr:not(.out) [data-k=name]','Bay Farm');k(g,'keepname');k(g,'nofrost');t(dev+' frosts emptied',g.input_value('.lyr:not(.out) [data-k=fl]')=='');look('own frosts')
        k(g,'keepfrost');t(dev+' both days asked for',S(g,'S.id')=='frosts');g.fill('.lyr:not(.out) [data-k=fl]','5/20');g.press('.lyr:not(.out) [data-k=fl]','Tab');g.wait_for_timeout(120);g.fill('.lyr:not(.out) [data-k=ff]','sept 28');k(g,'keepfrost');t(dev+' typed, then pressed at once',S(g,'S.id=="ground"&&S.fl==139&&S.ff==270'),S(g,'[S.id,S.fl,S.ff]'))
        k(g,'gk:sketch');k(g,'keepground');look('size');k(g,'setsize');t(dev+' length asked for',S(g,'S.id')=='size');g.fill('.lyr:not(.out) [data-k=len]','48');k(g,'setsize');t(dev+' sketch sized',S(g,'S.id=="garden"&&Math.abs(S.iw-48/.086)<2'),S(g,'S.iw'))
        k(g,'nogarden');look('own garden');k(g,'keepgarden');t(dev+' beds asked for',S(g,'S.id')=='garden');g.fill('.lyr:not(.out) [data-k=n]','7');k(g,'keepgarden');t(dev+' seven beds kept',S(g,'S.id=="crops"&&S.n==7'),S(g,'[S.id,S.n]'))
        k(g,'nocrops');t(dev+' no crop offered again',S(g,'S.crops.length')==0 and not g.locator('.til.pc1').count());k(g,'six');t(dev+' a crop asked for',S(g,'S.id')=='crops')
        k(g,'crop:kale');k(g,'crop:radish');k(g,'six');t(dev+' three beds each, one open',S(g,'S.beds.kale==3&&S.beds.radish==3'));k(g,'bed+:kale');k(g,'bed+:kale');t(dev+' never past the beds',S(g,'S.beds.kale')==4)
        # 5. stop, come back, and Quiet
        k(g,'later');t(dev+' stopped','crops are next' in g.inner_text('.tod') or 'A first plan' in g.inner_text('.tod'),g.inner_text('.tod')[:80]);k(g,'nottoday');k(g,'goon');t(dev+' back where it was',S(g,'S.id')=='plan',S(g,'S.id'))
        k(g,'quiet');t(dev+' quiet: no sentence, no offer',S(g,'S.quiet') and not g.locator('.lyr:not(.out) [data-a=mic]').count());k(g,'undo') if dev=='p' else g.click('.bar [data-a=undo]');t(dev+' Undo does not wake Scout',S(g,'S.quiet'));t(dev+' no errors, own',not g.err,g.err);g.close()
        # 6. alone, without Scout, to the end
        g=page(dev);k(g,'alone');g.fill('[data-k=addr]','Millbrook');k(g,'find');t(dev+' alone: no name offered',g.input_value('.lyr:not(.out) [data-k=name]')=='');g.fill('.lyr:not(.out) [data-k=name]','A');k(g,'keepname')
        for f,v in(('fl','May 1'),('ff','Oct 20')):g.fill(f'.lyr:not(.out) [data-k={f}]',v);g.press(f'.lyr:not(.out) [data-k={f}]','Tab');g.wait_for_timeout(120)
        k(g,'keepfrost');k(g,'gk:none');k(g,'keepground');k(g,'more:n');k(g,'more:n');k(g,'keepgarden');k(g,'crop:basil');k(g,'six');k(g,'plant');t(dev+' alone to the first job','Order your seed' in g.inner_text('.tod') and S(g,'S.beds.basil')==2);t(dev+' alone: no errors',not g.err,g.err);g.close()
    # 7. hands on the drawing
    g=page('l');k(g,'start');k(g,'here');g.fill('.lyr:not(.out) [data-k=name]','B');k(g,'keepname');k(g,'keepfrost');k(g,'keepground');g.wait_for_function('!T.moving()');g.wait_for_timeout(300)
    q=g.evaluate("(()=>{const c=document.querySelector('canvas').getBoundingClientRect(),z=c.width/1683;return [c.left+c.width/2,c.top+c.height/2,z]})()");s=g.evaluate("(()=>{const W=46.5,L=50;return Math.min(11,(1263-330)/(W+6),(758-170)/(L+6))})()")
    x,y=q[0]+(46.5/2+3)*s*q[2],q[1];g.mouse.move(x,y);g.mouse.down();g.mouse.move(x+6*s*q[2],y,steps=6);g.mouse.move(x+12.2*s*q[2],y,steps=8);g.mouse.up();g.wait_for_timeout(200);t('pull the side: beds come whole',S(g,'S.n')==15,S(g,'S.n'))
    g.wait_for_function('!T.moving()',timeout=6000);x0=S(g,'S.gx');g.mouse.click(q[0]-560*q[2],q[1]);g.wait_for_timeout(200);t('a press on the ground moves the garden',S(g,'S.gx')<x0-20,S(g,'S.gx'));g.close()
    # 8. a real phone, a small one, touch; and reduced motion
    for w,h in((390,780),(360,640),(320,568)):
        g=page('p',w,h,has_touch=True,is_mobile=True)
        def tap(a):g.locator(f'.app [data-a="{a}"]:visible').last.tap();g.wait_for_timeout(330)
        tap('start');tap('here');g.fill('.lyr:not(.out) [data-k=name]','C')
        for a in('keepname','keepfrost','keepground','keepgarden','six','plant'):
            g.wait_for_timeout(700);x=g.evaluate(SEE);t(f'{w}x{h} before {a}',not x,x);tap(a)
        t(f'{w}x{h} to the first job','Order your seed' in g.inner_text('.tod'));t(f'{w}x{h} no errors',not g.err,g.err);g.close()
    g=page('l',reduced_motion='reduce');k(g,'start');k(g,'here');g.fill('.lyr:not(.out) [data-k=name]','D');k(g,'keepname');t('reduced motion: at once',not g.evaluate('T.moving()'));g.close()
    # 9. smooth: the longest frame while the ground changes
    g=page('l');k(g,'start');g.fill('[data-k=addr]','40 Hollow Oak Road');g.evaluate("()=>{window.F=[];let a=performance.now();const f=n=>{F.push(n-a);a=n;requestAnimationFrame(f)};requestAnimationFrame(f)}")
    for a in('find','keepname','keepfrost','keepground','keepgarden'):k(g,a);g.wait_for_timeout(900)
    F=sorted(g.evaluate('F'));print('frames: middle %.1f ms, 95 of 100 under %.1f ms, longest %.0f'%(F[len(F)//2],F[int(len(F)*.95)],F[-1]))
    b.close()
print(ok,'held,',bad,'did not');sys.exit(bad>0)
