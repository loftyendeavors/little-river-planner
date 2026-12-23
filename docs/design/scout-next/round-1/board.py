from playwright.sync_api import sync_playwright
S='file:///home/claude/work/shots/'
def pc(n,t): return f'<figure class=pc><img src="{S}{n}.png"><figcaption>{t}</figcaption></figure>'
def ph(n,t): return f'<figure class=ph><img src="{S}{n}.png"><figcaption>{t}</figcaption></figure>'
H=f'''<style>body{{margin:0;padding:48px;background:#e9eee9;font:500 22px/30px "Instrument Sans",system-ui;color:#13241c;width:2704px}}h1{{font:600 44px/52px "Instrument Sans",system-ui;margin:0 0 24px}}h1+div{{margin-bottom:28px}}.r{{display:grid;gap:28px}}.p{{grid-template-columns:repeat(3,1fr)}}.f{{grid-template-columns:repeat(6,1fr);margin-bottom:72px}}figure{{margin:0}}img{{width:100%;display:block;border-radius:12px;box-shadow:0 2px 14px #0002}}figcaption{{padding-top:10px}}</style>
<h1>My farm</h1><div class="r p">{pc('fpc-1','Opened with nothing picked: what needs you, and why')}{pc('fpc-3','A planting open: Scout is already on it')}{pc('fpc-7','“Move to May 3”: shown, then moved, with Undo')}</div>
<div class="r f">{ph('fph-1','What needs you')}{ph('fph-2b','“What’s next?”')}{ph('fph-3','A planting open')}{ph('fph-5','It keeps the question for the next bed')}{ph('fph-6','Before and after, nothing changed yet')}{ph('fph-7','Moved, with Undo')}</div>
<h1>A new grower</h1><div class="r p">{pc('pc-n2','1. The farm and its frosts')}{pc('pc-n6','2. The ground, drawn as they answer')}{pc('pc-n8','4. A first plan, to change before planting')}</div>
<div class="r f">{ph('ph-n2','1. The farm')}{ph('ph-n4','2. The ground')}{ph('ph-n7','3. The crops')}{ph('ph-n8','4. A first plan')}{ph('ph-n9','Planted, and the first job')}{ph('ph-n11','From then on: my farm')}</div>'''
open('/tmp/board.html','w').write(H)
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); p=b.new_page(viewport={"width":2800,"height":1000}); p.goto('file:///tmp/board.html'); p.wait_for_timeout(1500); p.screenshot(path='out/Scout-round-1-pictures.png',full_page=True)
