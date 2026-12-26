O=/tmp/s2/out
python3 /tmp/s2/shot.py $O/g2.png 1707 842 "A.garden.open(G('Front Field South'),{})" $O/g2b.png 1707 842 "A.garden.open(G('Front Field South'),{})||document.querySelector('.np-beds button:nth-of-type(4)').click()" $O/g5.png 1707 842 "A.garden.open(G('House A'),{})" $O/g7.png 1707 842 "A.garden.open(G('Berry Patch'),{})" $O/g17.png 1707 842 "A.garden.open(G('Towers'),{})" $O/s1.png 1707 842 "P.setAsk('next')||A.garden.open(G('Front Field North'),{})" $O/wk.png 1707 842 "A.week()" $O/og.png 1707 842 "A.open()" $O/find.png 1707 842 "A.find()" $O/spot.png 1707 842 "A.find()||[...document.querySelectorAll('.np-row')].find(b=>b.textContent.includes('Cucumbers')).click()" $O/g11.png 1707 842 "A.garden.open(G('Dahlia Garden'),{})" $O/g5b.png 1707 842 "A.garden.open(G('House A'),{})||document.querySelector('.np-beds button:nth-of-type(2)').click()"
cd /tmp/s2 && python3 - <<'P'
from PIL import Image
a=['g2b','g5','g7','g17','s1','wk','og','find','spot','g11','g5b']
W,H=1000,493
for k,n in enumerate([a[:6],a[6:]]):
    im=Image.new('RGB',(W*2+10,(H+10)*3))
    for i,x in enumerate(n):
        p=Image.open('out/'+x+'.png').convert('RGB').resize((W,H),Image.LANCZOS); im.paste(p,((i%2)*(W+10),(i//2)*(H+10)))
    im.save(f'/tmp/s2/b{k+1}.png')
P
