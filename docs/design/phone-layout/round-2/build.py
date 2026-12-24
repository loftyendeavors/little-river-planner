import json,re,base64,io
from PIL import Image
s=open('page.html').read(); js=open('/home/claude/work/cc/docs/design/crop-card/round-10/cropcard.js').read()
crest=re.search(r"const CREST = '(.*?)';",js).group(1)
b=io.BytesIO(); Image.open('water.png').convert('RGB').save(b,'WEBP',quality=82)
s=s.replace('__CREST__',crest).replace('__FONT__',open('font.b64').read()).replace('__WATER__','data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()).replace('__DATA__',open('data.json').read())
open('Phone-layout-round-2.html','w').write(s); print(len(s))
