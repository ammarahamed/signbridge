from common import *
import json
from sklearn.cluster import KMeans
m,nn,thr=train(X,y,seed=1,reps=14,iters=16)
w=lambda a:[[float(f'{v:.4g}') for v in r] for r in a]
# per class finger openness (|mcp-tip|) for hints
Q=metric(X,1.45);Q3=Q.copy();Q3[...,2]*=-1
op=lambda Q:np.stack([np.linalg.norm(Q[:,a]-Q[:,b],axis=-1) for a,b in [(1,4),(5,8),(9,12),(13,16),(17,20)]],1)
O=op(Q);stats={str(c):[[round(float(v),3) for v in O[y==c].mean(0)],[round(float(v),3) for v in O[y==c].std(0)]] for c in sorted(set(y))}
# right-hand canonical exemplars: palm normal . curl direction
u,v=Q3[:,5]-Q3[:,0],Q3[:,17]-Q3[:,0];n=np.cross(u,v);curl=sum(Q3[:,t]-Q3[:,k] for t,k in[(8,5),(12,9),(16,13),(20,17)])
chi=(n*curl).sum(-1);left=chi<0
print('left share',left.mean(),{str(c):round(float(left[y==c].mean()),2) for c in sorted(set(y))})
R=Q3.copy();R[left,:,0]*=-1
# per class, per finger: usual place of its joints, usual spread, and how far 85% of people stray
R2=Q.copy();R2[left,:,0]*=-1;G=palm(R2);shape={}
for c in sorted(set(y)):
    g=G[y==c];mu=np.median(g,0);sd=np.maximum(g.std(0),.15);d=np.sqrt((((g-mu)/sd)**2).mean(-1))
    shape[str(c)]=[np.round(mu,3).tolist(),np.round(sd,3).tolist(),np.round(np.quantile(d,.85,axis=0),3).tolist()]
json.dump(dict(classes=[str(c) for c in m.classes_],W=[np.round(a.T,4).tolist() for a in m.coefs_],b=[np.round(a,4).tolist() for a in m.intercepts_],open=stats,shape=shape),open('letter-model.json','w'),separators=(',',':'))
ex={}
for c in sorted(set(y)):
    i=np.where(y==c)[0];A=R[i].reshape(len(i),-1);p=m.predict_proba(feats(metric(X[i],1.45)))[:,list(m.classes_).index(c)]
    good=p>=np.quantile(p,.4);D=((A[:,None]-A[None])**2).sum(-1)**.5
    s=np.sort(D[:,good],1)[:,:max(6,good.sum()//2)].mean(1)+9*(~good);k=s.argmin();ex[str(c)]=np.round(R[i[k]],3).tolist()
json.dump(ex,open('exemplars.json','w'),separators=(',',':'))
# parity + regression fixture
f=m.predict_proba(feats(metric(X,4/3)))
json.dump(dict(aspect=4/3,X=np.round(X,6).tolist(),y=y.tolist(),p=np.round(f,4).tolist()),open('fixture.json','w'))
print('train fit',(m.classes_[f.argmax(1)]==y).mean())
