import base64,gzip,json,os
from pathlib import Path
H=Path(__file__).resolve().parent;R=Path(os.environ.get('LRF','/home/claude/season'));read=lambda p:Path(p).read_text()
src=H/'pages.json.gz'
pages=gzip.decompress(src.read_bytes()).decode() if src.exists() else read('/home/claude/work/pages.json'); data=read(H/'data.json') if (H/'data.json').exists() else read('/home/claude/work/data.json')
font=base64.b64encode((R/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()
css=f'@font-face{{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,{font})}}\n'+read(R/'css/app.css')+read(H/'own.css')
page='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><script>const DATA='+data+',PAGES='+pages.replace('</','<\\/')+';'+read(H/'parts.js')+'</script></body></html>'
out=read(H/'shell.html').replace('__DATA__',base64.b64encode(gzip.compress(page.encode(),9,mtime=0)).decode())
(H/'Climate charts and widgets round 1.html').write_text(out);print(len(out))
