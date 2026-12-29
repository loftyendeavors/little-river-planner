"""Puts the page together as one file: python3 -I build.py OUT.html FONT.woff2 [BAR.html]. The bar and the phone's foot are the planner's own, read from its page."""
import base64, pathlib, re, sys
here = pathlib.Path(__file__).parent; root = here.parents[4]
out, font = sys.argv[1:3]
b64 = lambda p: base64.b64encode(pathlib.Path(p).read_bytes()).decode()
parts = (root / 'css/parts.css').read_text()
bar, foot = (here / 'bar.html').read_text().split('<!--FOOT-->')
css = (here / 'page.css').read_text().replace('url(land.webp)', f"url(data:image/webp;base64,{b64(here / 'land.webp')})")
icon = lambda d: f'<svg class="np-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="{d}"></path></svg>'
DOWN, FIND = icon('m6 9 6 6 6-6'), icon('M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM15.5 15.5 20 20')
crest = re.search(r'<svg[^>]*viewBox="0 0 100 100".*?</svg>', bar, re.S).group(0)
key = lambda k, t: f'<button type="button" data-k="{k}" aria-pressed="false"><i></i><b>0</b><span>{t}</span></button>'
html = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#dfe8e2"><title>The Map through the year</title><meta name="claude:search" content="A moving drawing of a farm planner's map played through the year. Slide or play the date and each bed takes color when it is planted, turns yellow-green while it is picked and empties when it is cleared. Keys show what is picking, growing, to plant soon and empty. Made-up farm.">
<style>@font-face{{font-family:"Instrument Sans";src:url(data:font/woff2;base64,{b64(font)}) format("woff2");font-weight:400 700;font-display:block}}
{parts}
{css}</style></head>
<body><div class="my-land"></div>
{bar}
<main class="np my" style="background:none">
<div class="my-head"><h1>Map</h1><button type="button" class="np-key">The year{DOWN}</button><button type="button" class="np-key"><span class="my-weekof"></span> <b class="my-week"></b></button><button type="button" class="np-key">Open ground <b class="my-open"></b></button><button type="button" class="np-key" data-look="go">{icon('M12 5v14M5 12h14')}Plant a crop</button></div>
<div class="my-top"><div><strong class="my-date"></strong><small></small></div><button type="button" class="np-key">The year{DOWN}</button><button type="button" class="np-key" data-bare aria-label="Find">{FIND}</button><button type="button" class="np-key np-crest" data-bare aria-label="Ask Scout">{crest}</button></div>
<div class="my-farm"><canvas role="img" aria-label="The farm's beds from above. The figures and the list say the same in words."></canvas><div class="my-names" aria-hidden="true"></div><div class="my-beds"></div><div class="my-tip" hidden></div></div>
<section class="my-foot" aria-label="The year">
<div class="my-day"><button type="button" class="np-key my-play" data-look="go" data-on="play" aria-label="Play the year">{icon('M8 5.5v13L18.5 12Z')}</button><div><strong class="big"></strong><p class="my-say"></p></div>
<div class="my-step"><button type="button" class="np-key my-back" data-bare aria-label="A day back">{icon('m15 5-7 7 7 7')}</button><button type="button" class="np-key my-on" data-bare aria-label="A day on">{icon('m9 5 7 7-7 7')}</button><button type="button" class="np-key my-now">Today</button></div></div>
<div class="my-mid"><div class="my-key" role="group" aria-label="Show only">{key('pick', 'Picking')}{key('grow', 'Growing')}{key('soon', 'Plant soon')}{key('empty', 'Empty')}<button type="button" class="my-chosen" hidden aria-label="Close this bed's year"><span></span>{icon('m6 6 12 12M18 6 6 18')}</button></div>
<div class="my-hill" role="slider" tabindex="0" aria-label="Day of the year" aria-valuemin="0" aria-valuemax="364"><div class="at"></div></div></div>
<div class="my-list"><h2></h2><ul></ul><p></p></div>
</section></main>
{foot}
<script>const DATA={(here / 'data.json').read_text()}</script>
<script>{(here / 'page.js').read_text()}</script></body></html>'''
pathlib.Path(out).write_text(html); print(len(html) // 1024, 'KB')
