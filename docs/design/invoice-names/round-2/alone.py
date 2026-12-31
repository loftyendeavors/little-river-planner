"""One page of its own that can be pressed, with nothing around it. usage: python3 alone.py <a built app folder> <out.html>"""
import base64, sys
from pathlib import Path
here, app, out = Path(__file__).resolve().parent, Path(sys.argv[1]), Path(sys.argv[2])
root = here.parents[3]
data = lambda f, t: f"data:{t};base64," + base64.b64encode(Path(f).read_bytes()).decode()
face = "@font-face{font-family:'Instrument Sans';font-weight:400 700;src:url(" + data(root / "fonts/instrument-sans-latin-standard-normal.woff2", "font/woff2") + ")}"
css = "".join((root / "css" / f"{n}.css").read_text() for n in ("parts", "page-farm", "page-orders", "page-orderbills")) + (here / "draw.css").read_text()
photos = ",".join(f'"{f.stem}":"{data(f, "image/webp")}"' for f in sorted((here / "photos").glob("*.webp")))
js = lambda p: "<script>" + Path(p).read_text().replace("</script", "<\\/script") + "</script>"
out.write_text(f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Invoice names, a drawing</title>
<meta name="claude:search" content="A drawing of a farm planner page that can be pressed. It sets an invoice as it reads today beside the same invoice with crop names, lists the names to check, and acts out making the items in QuickBooks. Everything in it is made up and nothing is sent.">
<style>{face}{css}
*, ::before, ::after {{ box-sizing: border-box; }}
body {{ margin: 0; color-scheme: light; background: #d9e6dd; color: var(--np-ink); font: 400 15px/20px 'Instrument Sans', sans-serif; -webkit-text-size-adjust: 100%; }}
button, input {{ font: inherit; cursor: pointer; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }}
.np-icon {{ width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }}
#alone, .inv {{ min-height: 100dvh; }}
.phone .inv {{ display: flex; flex-direction: column; }} .phone .inv-body, .phone .inv-bills {{ flex: 1; }}
.drawn {{ margin: 0; padding: 8px 16px 0; background: #13241c; color: #fff; text-align: center; }}
.when {{ display: block; }}
.drawn button {{ min-height: 44px; padding: 0 8px; border: 0; background: none; color: #bfe0cb; font-weight: 600; }}</style></head>
<body><p class="drawn">A drawing. Nothing goes to QuickBooks. The farm, kitchens and prices are made up.<span class="when"><button type="button" onclick="location.reload()">The First Time</button><button type="button" onclick="INV.set({{ page: 'names', stage: 'settled', later: true, differs: true, asks: false }})">Later In The Season</button></span></p><main id="alone"></main>
<script>const wide = () => document.body.classList.toggle('phone', innerWidth < 700); wide(); window.PHOTOS = {{{photos}}};</script>
{js(root / 'js/ui.js')}{js(root / 'js/parts.js')}{js(root / 'js/orderbills.js')}{js(here / 'data.js')}{js(here / 'draw.js')}
<script>INV.set({{ page: 'bills' }}); let was = innerWidth; addEventListener('resize', () => {{ if (innerWidth !== was) {{ was = innerWidth; wide(); INV.set({{}}); }} }});</script></body></html>""")
