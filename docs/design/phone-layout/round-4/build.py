"""Puts round 3's data, font and pictures into page.html. Run from this folder: python3 build.py"""
import json,re
s=open('../round-3/Phone-layout-round-3.html').read();g=lambda r:re.search(r,s,re.S).group(1)
D,_=json.JSONDecoder().raw_decode(s,s.index('const D=')+8)
p=open('page.html').read().replace('__CREST__',g(r'crest:`(.*?)`')).replace('__FONT__',g(r'font/woff2;base64,([^)]+)\)')).replace('__WATER__',g(r'WATER="(data:image/webp;base64,[^"]+)"')).replace('__DATA__',json.dumps(D,ensure_ascii=False))
open('Phone-layout-round-4.html','w').write(p);print(len(p))
