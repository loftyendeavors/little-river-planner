"""Makes drawing.html. Run data.cjs first. Needs nothing outside the repository."""
import base64,gzip,json
from pathlib import Path
H=Path(__file__).resolve().parent;R=H.parents[3];C=R/'docs/design/proposals/climate-charts';rd=lambda p:Path(p).read_text()
old=json.loads(gzip.decompress((C/'pages.json.gz').read_bytes()));P={'d':old['damp-d-all'],'p':old['damp-p-all']}
P={k:{'html':v['html'],'cls':v['cls']} for k,v in P.items()}
font=base64.b64encode((R/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()
css=f'@font-face{{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,{font})}}\n'+rd(R/'css/app.css')+rd(H/'climate-r7.css')+rd(H/'page.css')
js=lambda o:json.dumps(o,separators=(',',':')).replace('</','<\\/')
page='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><script>const DATA='+js(json.loads(rd(H/'data.json')))+',PAGES='+js(P)+';'+rd(H/'kept.js')+rd(H/'threats.js')+rd(H/'page.js')+'</script></body></html>'
out=rd(H/'shell.html').replace('__DATA__',base64.b64encode(gzip.compress(page.encode(),9,mtime=0)).decode());(H/'drawing.html').write_text(out);print(len(out))
