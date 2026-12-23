from common import *
from sklearn.cluster import KMeans
from sklearn.model_selection import StratifiedKFold,GroupKFold
kind,fold=sys.argv[1],int(sys.argv[2])
Q0=metric(X,1.5);bl=np.stack([np.linalg.norm(Q0[:,b]-Q0[:,a],axis=-1) for a,b in BONES],1)
g=KMeans(6,n_init=10,random_state=0).fit_predict(bl[:,[4,8,12,16,5,9]])
sp=list(StratifiedKFold(5,shuffle=True,random_state=0).split(X,y) if kind=='rand' else GroupKFold(6).split(X,y,g))
tr,te=sp[fold];m,nn,thr=train(X[tr],y[tr]);r=np.random.default_rng(9)
neg=openhands(X,y,r,200);sw=swaps(X[te],y[te],r,200,nn,thr)
np.savez(f'cv_{kind}_{fold}.npz',te=te,p=m.predict_proba(feats(metric(X[te],1.5))),c=m.classes_,no=m.predict_proba(feats(metric(neg,1.5))),ns=m.predict_proba(feats(metric(sw,1.5))))
