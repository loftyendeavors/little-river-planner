"""Puts the stills on two boards. usage: python3 boards.py <stills> <out>"""
import base64, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
font = Path(__file__).resolve().parents[4] / "fonts/instrument-sans-latin-standard-normal.woff2"
u = lambda f, t="image/png": f"data:{t};base64," + base64.b64encode(Path(f).read_bytes()).decode()
SETS = {"phone": (390, 4, [("way-in", "1. The Way In"), ("first", "2. The Invoice"), ("typing", "3. Changing A Name"), ("later", "4. Later In The Season")]),
  "laptop": (1440, 1, [("first", "The Page"), ("typing", "Changing A Name"), ("asks", "Before Anything Is Made"), ("later", "Later In The Season")])}
def board(kind, img, cols, cells):
    body = "".join(f"<figure><figcaption>{words}</figcaption><img src='{u(src / f'{kind}-{k}.png')}' style='width:{img}px'></figure>" for k, words in cells)
    return f"<style>@font-face{{font-family:I;src:url({u(font, 'font/woff2')});font-weight:400 700}}body{{margin:0;padding:32px;background:#fff;display:grid;grid-template-columns:repeat({cols},max-content);gap:32px;font:600 {28 if cols > 1 else 48}px/1.2 I}}figure{{margin:0}}figcaption{{margin-bottom:16px;color:#13241c}}img{{display:block;border:1px solid #b9c7bf;border-radius:18px}}</style>{body}"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for kind, (img, cols, cells) in SETS.items():
        g = b.new_page(viewport={"width": 64 + cols * (img + 2) + (cols - 1) * 32, "height": 600}, device_scale_factor=2 if cols > 1 else 1.25)
        g.set_content(board(kind, img, cols, cells)); g.wait_for_timeout(400); g.screenshot(path=str(out / f"invoice-names-{kind}.png"), full_page=True)
    b.close()
