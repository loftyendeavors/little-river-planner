"""python3 boards.py -> what-changed.png (the bar, before and now, and her words) and story.png (whole phones, numbered as in the film)."""
import asyncio,base64,sys
from playwright.async_api import async_playwright
from film import open_,H,r
R1=H+'/../scout-guide-1'
b64=lambda b:'data:image/png;base64,'+base64.b64encode(b).decode()
WORDS=[('Nine jobs today, two of them late. First, the Chameleon kale, three trays. Sown?','Nine jobs today, and two of them are late. Let’s start with the kale.','Did you sow the 3 trays of Chameleon?'),
('The cucumbers in House B. Are they out?','Now the old cucumbers in House B.','Are the plants out yet?'),
('I’ll leave them. Next, twenty pounds of cucumbers by Friday. How many did you pick?','Okay, they’ll stay on your list. On to the Cuke Tunnel. You need 20 more pounds of cucumbers by Friday.','How many did you pick?'),
('Twenty-two pounds, from the Cuke Tunnel. Save it?','22 pounds of cucumbers, from the Cuke Tunnel.','Is that right?'),
('The thrips in House A, bed two. Treated?','Saved, and that’s enough for Friday. Next, House A.','Did you treat the thrips in bed 2?'),
('House A. Autopilot would let it warm two degrees more. That one needs your press.','Great. While you’re there, autopilot would like to let House A get 2° warmer before the vents open.','If you agree, press Accept.'),
('The lettuce, all 265?','On to the towers.','Did you pick all 265 heads of lettuce?'),
('Salanova planted out?','Nice work.','Is the new Salanova planted in Tower Row 2?')]
CH=[('You can see whose turn it is','A glow around her moves with her voice. Blue means it’s your turn.'),('The progress line is gone','The ring around her fills instead: green is done, amber is left for later. “Job 3 of 9” says it in words.'),('The question stands out','What leads up to it is small. The question is large and sits right above the keys.'),('Your words, as she heard them','They show where the keys were. Before, a yes or a no didn’t show on the phone.'),('The keys say what they do','Larger too: 54 high, before 44.'),('A pause key','Before: no way to stop her partway.')]
CSS='''.b2{width:1840px;padding:48px;background:#fff;font:400 20px/28px "IS";color:#13241c}.b2 h1{font:640 50px/56px "IS";letter-spacing:-.028em;margin:0}.b2 h2{font:640 32px/38px "IS";letter-spacing:-.02em;margin:46px 0 18px}.b2 p{margin:8px 0 0;color:#43524a}
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:22px 30px}.cell{background:#dfe7e2;border-radius:28px;padding:26px;position:relative;display:flex;align-items:flex-end;min-height:0}.cell img{width:100%;display:block;border-radius:40px;box-shadow:0 6px 22px rgb(19 36 28/.16)}.lab{font:640 20px/26px "IS";color:#52645a;margin:0!important}.lab.n{color:#1f6b41}
.pn{position:absolute;width:40px;height:40px;border-radius:50%;background:#1f4fd1;color:#fff;font:700 21px/40px "IS";text-align:center;box-shadow:0 0 0 3px #fff}.ch{display:grid;grid-template-columns:repeat(3,1fr);gap:24px 30px;margin-top:30px}.ch div{position:relative;padding-left:56px}.ch .pn{left:0;top:0}.ch b{display:block;font-size:23px;line-height:30px}.ch span{color:#43524a}
.wt{display:grid;grid-template-columns:1fr 1.25fr;gap:0 40px}.wt>div{border-top:1px solid #d5dfd9;padding:14px 0}.wt .o{color:#52645a}.wt .nw b{display:block;font-weight:640;font-size:23px;line-height:30px}.wt .nw span{color:#43524a}.wt .h{border:0;font-weight:640;padding-bottom:8px}
.st{display:grid;grid-template-columns:repeat(5,1fr);gap:44px 26px;margin-top:34px}.st .t{position:relative;padding-left:52px;min-height:142px}.st .t b{display:block;font-size:21px;line-height:27px}.st .t span{display:block;font-size:17px;line-height:23px;color:#43524a;margin-top:3px}.st .pn{left:0;top:0}.st img{width:100%;display:block;border-radius:37px;box-shadow:0 0 0 2.5px #13241c}'''
async def main():
    async with async_playwright() as p:
        b1,a=await open_(p,R1,2);b2,g=await open_(p,H,2)
        async def bar(x,t,pad=0):
            await x.evaluate(f'draw({t})');return b64(await x.locator('#sb').screenshot())
        T=await g.evaluate('({s:st_,y:yt,AC,RE,FI})')
        old=[await bar(a,t) for t in(14.4,15.5,34.5)];new=[await bar(g,t) for t in(T['s'][2]+6.55,T['y'][2]+.6,T['AC']-.9)]
        co=await g.evaluate('CO');sh=[1.2,T['s'][0]+2.2,T['s'][0]+5.5,T['y'][0]+1.05,T['s'][2]+6.55,T['s'][3]+3.4,T['AC']-.95,T['s'][7]+4.0,T['s'][8]+1.8,T['FI']+2]
        ph=[]
        for t in sh:
            await g.evaluate(f'draw({t})');ph.append(b64(await g.locator('#ph').screenshot(omit_background=True)))
        pins=[[(1,'left:14px;top:14px'),(2,'left:14px;top:108px'),(3,'right:14px;top:47%'),(5,'right:8px;bottom:42px'),(6,'right:8px;top:22px')],[(4,'right:8px;bottom:42px')],[]]
        cell=lambda im,ps=[]:f'<div class="cell"><img src="{im}">'+''.join(f'<i class="pn" style="{s}">{n}</i>' for n,s in ps)+'</div>'
        h='<h1>Scout’s bar, before and now</h1><p>Second drawing, December 23, 2026. The motion you liked stays. Thursday, July 8, from your plan; what was picked, found and late is made up.</p>'
        h+='<div class="cols" style="margin-top:34px">'+''.join(f'<p class="lab" style="font-size:24px;color:#13241c">{x}</p>' for x in('She asks','You answer','She needs your press'))+'</div>'
        h+='<p class="lab" style="margin:16px 0 8px!important">Before</p><div class="cols">'+''.join(cell(i) for i in old)+'</div><p class="lab n" style="margin:26px 0 8px!important">Now</p><div class="cols">'+''.join(cell(i,q) for i,q in zip(new,pins))+'</div>'
        h+='<div class="ch">'+''.join(f'<div><i class="pn">{i+1}</i><b>{x}</b><span>{y}</span></div>' for i,(x,y) in enumerate(CH))+'</div>'
        h+='<h2>What she says</h2><div class="wt"><div class="h o">Before</div><div class="h">Now</div>'+''.join(f'<div class="o">{o}</div><div class="nw"><span>{l}</span><b>{q}</b></div>' for o,l,q in WORDS)+'</div>'
        s='<h1>Scout takes you through the day, second drawing</h1><p>Stills from the film, with the same numbers. Late jobs first, then place by place.</p><div class="st">'+''.join(f'<div><div class="t"><i class="pn">{i+1}</i><b>{z[1]}</b><span>{z[2]}</span></div><img src="{ph[i]}"></div>' for i,z in enumerate(co))+'</div>'
        c=await b2.new_page(viewport={'width':1840,'height':900},device_scale_factor=1.25)
        from film import face
        for n,x in(('what-changed',h),('story',s)):
            await c.set_content(f'<meta charset="utf-8"><style>{face}*{{box-sizing:border-box}}body{{margin:0;-webkit-font-smoothing:antialiased}}i{{font-style:normal}}{CSS}</style><div class="b2">{x}</div>');await c.wait_for_timeout(500);await c.locator('.b2').screenshot(path=f'{H}/{n}.png')
        await b1.close();await b2.close()
if __name__=='__main__':asyncio.run(main())
