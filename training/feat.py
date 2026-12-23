import numpy as np
BONES=[(0,1),(1,2),(2,3),(3,4),(0,5),(5,6),(6,7),(7,8),(0,9),(9,10),(10,11),(11,12),(0,13),(13,14),(14,15),(15,16),(0,17),(17,18),(18,19),(19,20)]
TIPS=[4,8,12,16,20]
def metric(P,asp): # P n,21,3 (mediapipe) -> isotropic, y up, wrist origin, bone-length scale
    asp=np.broadcast_to(asp,(len(P),))[:,None]
    Q=np.stack([P[...,0]*asp,-P[...,1],P[...,2]*asp],-1);Q=Q-Q[:,:1]
    L=sum(np.linalg.norm(Q[:,b]-Q[:,a],axis=-1) for a,b in BONES)/20
    return Q/L[:,None,None]
def feats(Q):
    n=len(Q);d=lambda a,b:np.linalg.norm(Q[:,a]-Q[:,b],axis=-1)
    f=[Q[:,1:].reshape(n,-1)/2]
    f.append(np.stack([d(4,j) for j in range(5,21)],1)/2)
    f.append(np.stack([d(TIPS[i],TIPS[j]) for i in range(1,5) for j in range(i+1,5)],1)/2)
    f.append(np.stack([d(0,t) for t in TIPS]+[d(m,t) for m,t in [(5,8),(9,12),(13,16),(17,20)]],1)/2)
    return np.concatenate(f,1)
def rotz(Q,a):
    c,s=np.cos(a)[:,None],np.sin(a)[:,None]
    return np.stack([Q[...,0]*c-Q[...,1]*s,Q[...,0]*s+Q[...,1]*c,Q[...,2]],-1)
def rotax(Q,i,j,a):
    c,s=np.cos(a)[:,None],np.sin(a)[:,None];o=Q.copy()
    o[...,i]=Q[...,i]*c-Q[...,j]*s;o[...,j]=Q[...,i]*s+Q[...,j]*c
    return o
# Where each finger sits, measured from the palm so the camera angle drops out.
FJ=[[2,3,4],[6,7,8],[10,11,12],[14,15,16],[18,19,20]]
def palm(Q): # right-hand, normalised -> n,5,9
    un=lambda v:v/np.linalg.norm(v,axis=-1,keepdims=True)
    yy=un(Q[:,[5,9,13,17]].mean(1));a=Q[:,5]-Q[:,17];xx=un(a-yy*(a*yy).sum(-1,keepdims=True))
    B=np.stack([xx,yy,np.cross(xx,yy)],1)
    return np.einsum('nij,nfkj->nfki',B,Q[:,FJ]).reshape(len(Q),5,9)
def aug(P,rng):
    n=len(P);Q=metric(P,rng.uniform(1.2,1.8,n))
    Q=Q*np.where(rng.random(n)<.5,-1,1)[:,None,None]**np.array([1,0,0]) if False else Q*np.stack([np.where(rng.random(n)<.5,-1,1),np.ones(n),np.ones(n)],1)[:,None]
    Q=rotz(Q,rng.normal(0,.17,n))
    # laptop and phone cameras look up or down at the hand
    Q=rotax(rotax(Q,1,2,rng.normal(0,.25,n)),2,0,rng.normal(0,.2,n))
    Q=Q*np.stack([np.ones(n),np.ones(n),rng.uniform(.7,1.3,n)],1)[:,None]
    return Q+rng.normal(0,.03,Q.shape)
