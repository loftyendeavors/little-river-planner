"""Straighten the bare stem of each picture into a strip: along the stem (rows) by across it (columns)."""
import numpy as np,cv2
from scipy.interpolate import splprep,splev
from scipy import ndimage as N
PTS=dict(gold=[(409,975),(410,1024),(414,1099),(410,1155),(399,1211),(380,1280),(351,1339),(307,1399),(260,1439),(210,1471),(150,1491)],striped=[(422,1060),(422.5,1086),(420,1142),(414,1192),(398,1255),(379,1311),(351,1361),(314,1414),(276,1446),(239,1461),(208,1465)])
HW=30
def line(p,n=4000,s=0):
    (t,_)=splprep(np.array(p,float).T,s=s,k=3);x,y=splev(np.linspace(0,1,n),t);d=np.concatenate([[0],np.cumsum(np.hypot(np.diff(x),np.diff(y)))]);u=np.arange(0,d[-1],1.);X=np.interp(u,d,x);Y=np.interp(u,d,y);tx=np.gradient(X);ty=np.gradient(Y);l=np.hypot(tx,ty);return X,Y,tx/l,ty/l
def straight(f):
    I=np.load(f+'.npy');P=PTS[f]
    for it in range(3):
        X,Y,tx,ty=line(P,s=len(P)*(.0 if it==0 else 2.));v=np.arange(-HW,HW+.01,1.);mx=(X[:,None]-ty[:,None]*v).astype(np.float32);my=(Y[:,None]+tx[:,None]*v).astype(np.float32)
        T=cv2.remap(I,mx,my,cv2.INTER_CUBIC);a=np.clip(T[...,3]/255,0,1);a[:,np.abs(v)>20]=0;w=a.sum(1);c=(a*v).sum(1)/np.maximum(1,w);c=N.median_filter(c,61,mode='nearest');c=N.gaussian_filter1d(c,25,mode='nearest');i=np.linspace(0,len(X)-1,14).astype(int);P=[(X[k]-ty[k]*c[k],Y[k]+tx[k]*c[k]) for k in i]
    print(f,'length',len(X),'width',np.median(w[60:-30]).round(1),'start',(X[0],Y[0]),(tx[0],ty[0]));return T,w,(X,Y,tx,ty)
if __name__=='__main__':
    R=[]
    for f in PTS:
        T,w,L=straight(f);np.savez(f+'-strip.npz',T=T,w=w,X=L[0],Y=L[1],tx=L[2],ty=L[3]);a=T[...,3:]/255;v=(T[...,:3]*a+np.array([[[40,60,120]]])*(1-a)).clip(0,255);v=np.rot90(v);R.append(np.pad(v,((4,4),(0,650-v.shape[1]),(0,0))))
    cv2.imwrite('strips.png',cv2.resize(np.vstack(R)[:,:,::-1].astype(np.uint8),None,fx=2.4,fy=2.4,interpolation=cv2.INTER_CUBIC))
