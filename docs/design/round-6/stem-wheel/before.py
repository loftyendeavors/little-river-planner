"""python3 before.py: before-phone.png, round 15's page at plant 1, sliding, 12.8 in the middle, as phone.png"""
import os
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');g=b.new_page(viewport={'width':390,'height':844},device_scale_factor=2)
    g.goto('file://'+os.path.abspath(H+'/../../proposals/walk-slide/round-15/walk-r15-press-it.html')+'#wheel');g.wait_for_timeout(700)
    g.evaluate("S.start=13;S.pl=0;S.mm=[0,0,0];S.page='wheel';draw();WH.set(12.8)");g.wait_for_timeout(400);g.screenshot(path=H+'/before-phone.png');b.close()
