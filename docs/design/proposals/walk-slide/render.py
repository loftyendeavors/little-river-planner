import sys
from turgor import *
SPP=28
import os
for tok in sys.argv[1].split(','):
    n,w,u=tok.split('='); 
    if os.path.exists(O+n+'.png'): continue
    reset(); c=tomato(float(w),float(u)); light(); shoot(n,*c,900,SPP)
