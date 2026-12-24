"""python3 press.py: puts the type and the picture into press.src.html as one file, setup-4-press-it.html."""
import re,os,base64
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
open('setup-4-press-it.html','w',encoding='utf8').write(r('press.src.html').replace('/*FACE*/',face).replace('/*AIR*/','data:image/webp;base64,'+base64.b64encode(open('aerial.webp','rb').read()).decode()))
print(os.path.getsize('setup-4-press-it.html')//1024,'KB')
