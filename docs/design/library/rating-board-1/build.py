"""Puts the rating board together from its parts, taking the typefaces, pictures and beds from the board as it stands.
python3 build.py"""
import re
F='UI-rating-board-1.html';s=open(F,encoding='utf8').read()
faces=''.join(re.findall(r'@font-face\{[^}]*\}',s));data=s[s.index('<script>const I=')+8:s.index('const RM=')]
head=s[:s.index('<style>')+7];mid=s[s.index('</style>'):s.index('<script>const I=')]
r=lambda f:open(f,encoding='utf8').read()
open(F,'w',encoding='utf8').write(head+faces+r('style.css')+mid+'<script>'+data+''.join(r(f+'.js') for f in('core','a','d','g','main'))+'</script></body></html>')
