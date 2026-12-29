from PIL import Image
def col(names,out):
    ims=[Image.open(f'out/{n}.png').convert('RGB') for n in names]; o=Image.new('RGB',(max(i.width for i in ims),sum(i.height for i in ims)),(217,230,221)); y=0
    for i in ims: o.paste(i,(0,y)); y+=i.height
    o.save(f'out/{out}.png')
def row(names,out):
    ims=[Image.open(f'out/{n}.png').convert('RGB') for n in names]; o=Image.new('RGB',(sum(i.width for i in ims)+20*(len(ims)-1),max(i.height for i in ims)),'white'); x=0
    for i in ims: o.paste(i,(x,0)); x+=i.width+20
    o.save(f'out/{out}.png')
C = ['lettuce_head', 'cherry', 'cilantro', 'carrot']
C[1] = 'tomato_cherry'
col([f'2-{c}' for c in C], '1-months'); col([f'1-{c}' for c in C], '3-bar'); col([f'3-{c}' for c in C[:3]], '4-next-weeks')
row(['phone-2', 'phone-1', 'phone-3'], '5-phones'); col(['0-lettuce_head', '2-lettuce_head'], '6-now-and-new')
import shutil; shutil.copy('out/page-2.png', 'out/2-page.png')
