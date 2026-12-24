"""Every word on screen, drawn by the browser on a clear ground."""
import re,os,json
from playwright.sync_api import sync_playwright
from times import *
T='/tmp/film/ov';os.makedirs(T,exist_ok=True)
LIB='/home/claude/live/docs/design/library/'
FACE=re.search(r'@font-face\{font-family:"IS"[^}]*\}',open(LIB+'rating-board-1/UI-rating-board-1.html',encoding='utf8').read()).group(0)
CREST='<svg viewBox="0 0 100 100"><path fill="#10231c" d="M19 87Q42 60 25 41L62 24Q69 31 72 39Q80 40 87 48Q80 47 74 51C81 63 72 68 68 58Q65 69 81 87Q51 108 19 87Z"/><path fill="#fff" stroke="#10231c" stroke-width="4.8" stroke-linejoin="round" d="M32 57Q25 53 30 44Q20 48 16 55C7 50 11 35 23 30Q16 31 11 36C9 20 29 10 47 17Q44 13 37 12C46 0 68 3 71 17Q83 12 88 26L82 25Q91 37 79 41Q78 36 73 33Q74 38 70 41L61 36Q58 45 46 47Q35 48 32 57Z"/><circle cx="64.5" cy="45.5" r="3.2" fill="#fff"/></svg>'
# (name, who, words, from, to, place)   place: side = beside the phone, low = along the bottom, dark = beside the phone on green
w=lambda k,x:L[k][4]+x-L[k][2]
C=[
('h1','him','Morning, Scout. What’ve we got today?',.9,3.1,'low'),
('m1a','her','Morning! Nothing’s late.',w('m1',.16),w('m1',2.06),'low'),
('m1b','her','You’ve got five trays of cabbage to sow.',w('m1',2.12),w('m1',4.4),'side'),
('m1c','her','And it’s Monday, so we’ll walk the houses.',w('m1',4.44),w('m1',7.0),'side'),
('m2a','her','Twenty-two pounds, Cuke Tunnel, bed one.',w('m2',7.88),w('m2',11.0),'side'),
('m2b','her','Want me to save that?',w('m2',11.04),20.1,'side'),
('h3','him','Yep.',20.15,20.95,'side'),
('m3a','her','Saved.',w('m3',12.96),w('m3',13.9),'side'),
('m3b','her','And House A... it’s seventy-four in there, and warming up fast.',w('m3',14.04),w('m3',19.1),'low'),
('m3c','her','Autopilot wants the vents open sooner. Your call.',w('m3',19.2),30.6,'low'),
('h4','him','Yeah, go ahead.',at('h4'),en('h4',.4),'low'),
('m4','her','Done.',at('m4'),at('m4',.95),'low'),
('h5','him','All right, let’s walk House A.',at('h5'),35.55,'low'),
('m5','her','Okay! How do the tomatoes look?',at('m5'),en('m5',.35),'side'),
('h6','him','Better than last week. Still a little leafy.',at('h6'),en('h6',.3),'side'),
('m6a','her','So, still lush.',w('m6',.13),w('m6',2.2),'side'),
('m6b','her','How thick are the stems?',w('m6',2.26),46.7,'side'),
('h7','him','Thirteen, fourteen, thirteen.',at('h7'),en('h7',.4),'side'),
('m7a','her','Thirteen. Got it.',w('m7',4.6),w('m7',6.15),'side'),
('m7b','her','Anything new in there?',w('m7',6.24),53.3,'side'),
('h8','him','Yeah, some thrips.<br>Bed two, by the door.',at('h8'),en('h8',.3),'side'),
('m8','her','Okay, I’ll put that on your list.',at('m8'),en('m8',.4),'side'),
('m9a','her','So, last week we ran those beds a little drier, to steer them generative.',w('m9',11.2),w('m9',15.6),'side'),
('m9b','her','And it’s working... just not all the way.',w('m9',15.72),w('m9',18.5),'side'),
('m10a','her','This week, leave five fruit on each new cluster, instead of four.',w('m10',19.3),w('m10',23.2),'side'),
('m10b','her','That pulls them away from leaf, and toward fruit.',w('m10',23.3),w('m10',26.05),'side'),
('h9','him','Okay. Let’s do it.',at('h9'),en('h9',.25),'side'),
('m11','her','You got it. It’s on your list.',at('m11'),78.2,'side'),
('c1','new','Your week,<br>and the work in it',78.5,81.2,'dark'),
('c2','new','Scout takes you<br>through the jobs',81.4,84.1,'dark'),
('c3','new','Count your seed<br>with Scout',84.3,87.05,'dark'),
('c4','new','Press an empty stretch, and see what would grow there',87.3,89.98,'low'),
('c5','new','Autopilot plans the water, zone by zone',90.2,92.9,'low'),
('c6','new','One step toward fruit, and Autopilot warms the day',93.1,95.8,'low'),
('h10','him','Thanks, Scout.',at('h10'),at('h10',1.05),'low'),
('m12','her','Anytime. See you in the morning.',at('m12'),at('m12',2.5),'low')]
CSS=FACE+"""*{box-sizing:border-box;margin:0}body{background:transparent;font-family:IS;color:#10231c;-webkit-font-smoothing:antialiased}
.side,.dark{width:800px;padding:20px}.side p{font:640 58px/66px IS;letter-spacing:-.03em;text-wrap:balance}.side.him p{color:#3f5a4c;font-weight:560}.dark p{font:660 84px/88px IS;letter-spacing:-.038em;color:#fff}
.cr{width:76px;height:76px;border-radius:99px;background:#fff;display:grid;place-items:center;box-shadow:0 0 0 3px #1f7a49;margin-bottom:24px}.cr svg{width:52px;height:52px}
.low{display:inline-flex;align-items:center;gap:20px;background:#fff;border-radius:28px;padding:18px 34px 18px 20px;margin:40px;box-shadow:0 12px 40px #10231c40,0 0 0 1px #10231c14;max-width:1500px}.low p{font:640 42px/50px IS;letter-spacing:-.025em;white-space:nowrap}.low.him,.low.new{padding:18px 36px}.low.him{background:#17402c;box-shadow:0 12px 40px #10231c40}.low.him p{color:#fff}.low .cr{margin:0;width:62px;height:62px;flex:none}.low .cr svg{width:42px;height:42px}
.tag{display:inline-flex;align-items:center;gap:14px;background:#f2b544;color:#2a1c00;font:680 32px/40px IS;letter-spacing:-.01em;border-radius:99px;padding:11px 28px 12px 24px;margin:20px}.tag i{width:14px;height:14px;border-radius:9px;background:#2a1c00}
.end{width:1920px;height:1080px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}.end .cr{width:190px;height:190px;box-shadow:0 0 0 7px #1f7a49;margin-bottom:34px}.end .cr svg{width:130px;height:130px}.end h1{font:700 150px/150px IS;letter-spacing:-.05em}.end h3{font:560 42px/52px IS;margin-top:18px;letter-spacing:-.02em}.end h5{font:480 28px/38px IS;color:#3f5a4c;margin-top:44px}"""
if __name__=='__main__':
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);p=b.new_page(viewport={'width':1920,'height':1080})
        def put(n,h):
            p.set_content(f'<style>{CSS}</style><div id=x style="display:inline-block">{h}</div>');p.evaluate('document.fonts.ready');p.wait_for_timeout(40);p.locator('#x').screenshot(path=f'{T}/{n}.png',omit_background=True)
        cr=f'<div class=cr>{CREST}</div>'
        for n,who,t,a,z,pl in C:put(n,f'<div class="{pl} {who}">{cr if who=="her" else ""}<p>{t}</p></div>')
        put('end',f'<div class=end>{cr}<h1>Scout</h1><h3>Little River Farm, Cape Cod</h3><h5>Still being built. Some screens are designs on the way, and some readings are samples.</h5></div>')
        b.close()
