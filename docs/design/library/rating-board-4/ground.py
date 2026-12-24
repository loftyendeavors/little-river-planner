"""python3 ground.py <the 1180 x 700 ground picture> -> ground.webp: his drawn map three times as large, its edges sharpened again so it holds up close in,
and its light evened: the woods lifted out of near black, so the beds are what the eye finds first. No color is taken out."""
import sys,numpy as np
from PIL import Image,ImageFilter
i=Image.open(sys.argv[1]).convert('RGB');W,H=i.size;k=3
b=i.resize((W*k,H*k),Image.BICUBIC);m=b.filter(ImageFilter.MedianFilter(7))
hi,lo=(np.asarray(m.filter(f(9))).astype(float) for f in(ImageFilter.MaxFilter,ImageFilter.MinFilter))
s=np.asarray(m).astype(float);s=s+2.6*(s-np.asarray(m.filter(ImageFilter.GaussianBlur(4))).astype(float));s=np.clip(s,lo,hi)          # sharper, never past what stands next to it
a=np.asarray(Image.fromarray(s.astype('uint8')).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.6))).astype(float)/255
w=np.array([.299,.587,.114]);l=(a*w).sum(2,keepdims=True)
n=l+.135*np.clip(1-l/.52,0,1)**.8                      # only the darks come up
o=l+(a-l)*(n/np.maximum(l,.05))*np.where(l<.3,.74,1.);o=o-l+n
o=o*np.array([1.012,1.0,.968])                          # a touch warmer
Image.fromarray((np.clip(o,0,1)*255).astype('uint8')).save('ground.webp',quality=86,method=6)
