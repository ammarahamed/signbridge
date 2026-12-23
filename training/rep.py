from common import *
import glob
for k in('rand','group'):
    P=[];T=[];O=[];W=[]
    for f in sorted(glob.glob(f'cv_{k}_*.npz')):
        d=np.load(f);P.append(d['p']);T.append(d['te']);O.append(d['no']);W.append(d['ns']);C=d['c']
    P=np.concatenate(P);t=np.concatenate(T);O=np.concatenate(O);W=np.concatenate(W);yi=np.searchsorted(C,y[t]);L=C!='none'
    print(k,'top1',(P.argmax(1)==yi).mean().round(3))
    for th in(.5,.6,.7):
        ok=(P>=th);own=ok[np.arange(len(P)),yi];o=ok&L;o[np.arange(len(P)),yi]=False
        print(th,'right',own.mean().round(3),'wrong pair %',round(100*o.sum()/len(P)/24,3),'openhand passes any',((O>=th)&L).any(1).mean().round(3),'swap',((W>=th)&L).any(1).mean().round(3))
    print({str(c):round(float((P[yi==i].argmax(1)==i).mean()),2) for i,c in enumerate(C) if L[i]})
