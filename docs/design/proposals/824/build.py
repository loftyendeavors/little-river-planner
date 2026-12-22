"""Makes drawing.html from the captured pages (page.json.gz, by capture.py) and the new parts (parts.js, own.css).   python3 build.py"""
import base64, gzip, json
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[3]
read = lambda p: Path(p).read_text()
font = base64.b64encode((ROOT / 'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()
css = f'@font-face{{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,{font})}}\n' + read(ROOT / 'css/app.css') + read(HERE / 'season.css') + read(HERE / 'own.css')   # season.css: the Season page's styles (#1043), until they are in css/app.css
pages = gzip.decompress((HERE / 'page.json.gz').read_bytes()).decode().replace('</', '<\\/')
page = f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>{css}</style></head><body><script>const PROF={read(HERE / "roof.json").strip()},PAGES={pages};{read(HERE / "parts.js")}</script></body></html>'
out = read(HERE / 'shell.html').replace('__DATA__', base64.b64encode(gzip.compress(page.encode(), 9, mtime=0)).decode())
(HERE / 'drawing.html').write_text(out); print(len(out))
