import json,glob,sys,os,collections
import numpy as np
root=sys.argv[1];X=[];y=[];bad=0;names=[]
for d in sorted(os.listdir(root)):
    if len(d)!=1: continue
    for f in sorted(glob.glob(f'{root}/{d}/*.json')):
        try:
            a=json.load(open(f)); p=np.array([[q['x'],q['y'],q['z']] for q in a],float)
            assert p.shape==(21,3)
        except Exception as e: bad+=1; continue
        X.append(p);y.append(d);names.append(f)
X=np.array(X);y=np.array(y);print(X.shape,bad)
np.savez(sys.argv[2],X=X,y=y)
# handedness/aspect sanity, near duplicate
print('range',X.min((0,1)),X.max((0,1)))
F=X.reshape(len(X),-1);D=((F[:,None]-F[None])**2).sum(-1)**.5;np.fill_diagonal(D,9);print('near-dup <.02:',(D.min(1)<.02).mean(),'<.05',(D.min(1)<.05).mean())
nn=D.argmin(1);print('raw 1nn label agree',(y[nn]==y).mean())
