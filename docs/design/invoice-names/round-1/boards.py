"""Puts the stills on two boards. usage: python3 boards.py <stills> <out>"""
import base64, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
src, out = Path(sys.argv[1]), Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
font = Path(__file__).resolve().parents[4] / "fonts/instrument-sans-latin-standard-normal.woff2"
u = lambda f, t="image/png": f"data:{t};base64," + base64.b64encode(Path(f).read_bytes()).decode()
NAMES = {2: "The Invoice First", 1: "One List", 3: "Photos"}
def board(kind, width, img, cols):
    cells = "".join(f"<figure><figcaption>{'ABC'[i]}. {n}</figcaption><img src='{u(src / f'{kind}-{k}.png')}' style='width:{img}px'></figure>" for i, (k, n) in enumerate(NAMES.items()))
    return f"<style>@font-face{{font-family:I;src:url({u(font, 'font/woff2')});font-weight:400 700}}body{{margin:0;padding:32px;width:{width}px;box-sizing:border-box;background:#fff;display:grid;grid-template-columns:repeat({cols},max-content);gap:32px;font:600 {30 if cols > 1 else 48}px/1.2 I}}figure{{margin:0}}figcaption{{margin-bottom:16px;color:#13241c}}img{{display:block;border:1px solid #b9c7bf;border-radius:18px}}</style>{cells}"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for name, args, w in (("phone", ("phone", 1304, 390, 3), 1304), ("laptop", ("laptop", 1506, 1440, 1), 1506)):
        g = b.new_page(viewport={"width": w, "height": 600}, device_scale_factor=2 if name == "phone" else 1.5)
        g.set_content(board(*args)); g.wait_for_timeout(400); g.screenshot(path=str(out / f"three-forms-{name}.png"), full_page=True)
    b.close()
