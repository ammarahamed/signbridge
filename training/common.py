import sys,warnings;warnings.filterwarnings('ignore')
import numpy as np
from sklearn.neural_network import MLPClassifier
from sklearn.neighbors import NearestNeighbors
from feat import *
z=np.load('d.npz');X,y=z['X'],np.array([{'J':'I','Z':'1'}.get(str(c),str(c)) for c in z['y']])
FING=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]]
def openhands(P,y,rng,n):
    # spread / straighten all fingers of B samples: hand shapes that are NOT letters
    B=P[y=='B'];Q=B[rng.integers(len(B),size=n)].copy()
    for i in range(n):
        t=rng.random();sp=rng.uniform(.02,.3) if t<.7 else rng.uniform(.24,.34)
        for f,s in zip(FING[1:],(1.2,.4,-.4,-1.2)):
            sgn=np.sign(Q[i,5,0]-Q[i,17,0]);a=sgn*s*sp;c,si=np.cos(a),np.sin(a);o=Q[i,f[0]].copy();d=Q[i,f]-o;d[:,0]*=1.5
            Q[i,f]=o+np.stack([(d[:,0]*c-d[:,1]*si)/1.5,d[:,0]*si+d[:,1]*c,d[:,2]],1)
        if t<.7: # thumb out
            o=Q[i,1].copy();sgn=np.sign(Q[i,5,0]-Q[i,17,0]);L=np.linalg.norm(Q[i,9,:2]-Q[i,0,:2])
            for k,j in enumerate([2,3,4],1): Q[i,j]=o+np.array([sgn*.2*k*L/1.5,-.2*k*L,0])
    return Q
def swaps(P,y,rng,n,nn=None,thr=None):
    out=[]
    M=metric(P,1.5)
    i=rng.integers(len(P),size=n*3);j=rng.integers(len(P),size=n*3);A=P[i].copy()
    for k in range(len(i)):
        for f in rng.choice(4,size=rng.integers(1,3),replace=False)+1:
            s=np.linalg.norm(P[i[k],9]-P[i[k],0])/np.linalg.norm(P[j[k],9]-P[j[k],0])
            A[k,FING[f]]=A[k,FING[f][0]]+(P[j[k],FING[f]]-P[j[k],FING[f][0]])*s
    d=nn.kneighbors(feats(metric(A,1.5)),1)[0][:,0]
    return A[d>thr][:n]
def train(P,y,seed=0,reps=10,iters=14):
    r=np.random.default_rng(seed);F=feats(metric(P,1.5));nn=NearestNeighbors(n_neighbors=2).fit(F)
    thr=np.quantile(nn.kneighbors(F,2)[0][:,1],.97)*1.15
    N=np.concatenate([swaps(P,y,r,500,nn,thr),openhands(P,y,r,250)])
    P2=np.concatenate([P,N]);y2=np.concatenate([y,['none']*len(N)])
    A=np.concatenate([feats(aug(P2,r)) for _ in range(reps)]);Y=np.tile(y2,reps)
    return MLPClassifier((64,),alpha=3e-3,batch_size=256,max_iter=iters,random_state=seed).fit(A,Y),nn,thr
