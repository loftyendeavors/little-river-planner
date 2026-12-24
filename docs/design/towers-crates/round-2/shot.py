"""python3 shot.py page.html out.png [width] [scale] [selector]"""
import sys,os
from playwright.sync_api import sync_playwright
a=sys.argv
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':int(a[3]) if len(a)>3 else 1900,'height':1000},device_scale_factor=float(a[4]) if len(a)>4 else 1)
    g.on('console',lambda c:print(c.text));g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath(a[1]));g.wait_for_timeout(2000)
    (g.locator(a[5]).first.screenshot(path=a[2],omit_background=True) if len(a)>5 else g.screenshot(path=a[2],full_page=True));b.close()
