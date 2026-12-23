from common import *
import json
ex=json.load(open('exemplars.json'))
Q=metric(X,1.45);Q[...,2]*=-1
u,v=Q[:,5]-Q[:,0],Q[:,17]-Q[:,0];n=np.cross(u,v);curl=sum(Q[:,t]-Q[:,k] for t,k in[(8,5),(12,9),(16,13),(20,17)])
Q[(n*curl).sum(-1)<0,:,0]*=-1
i=np.where(y=='1')[0];A=Q[i];s=A[:,8,1]-np.abs(A[:,9,0])-np.abs(A[:,8,0]-A[:,5,0])-.5*np.abs(A[:,8,2]);good=np.linalg.norm(A[:,12]-A[:,9],axis=1)<1.6
ONE=A[np.argmax(s-9*~good)]
E_={k:np.array(p) for k,p in ex.items()}
def rot(P,f,ang):
    P=P.copy();o=P[f[0]].copy();c,s=np.cos(ang),np.sin(ang);d=P[f]-o
    P[f]=o+np.stack([d[:,0]*c-d[:,1]*s,d[:,0]*s+d[:,1]*c,d[:,2]],1);return P
B=E_['B'];SP=B
for f,a in zip(FING[1:],(-.16,-.03,.12,.28)): SP=rot(SP,f,a)
L=E_['L'];five=SP.copy();five[1:5]=L[1:5]-L[0]+SP[0]
ONE=L.copy();ONE[1:5]=E_['V'][1:5]
three=E_['V'].copy();three[1:5]=L[1:5]
F=E_['F']
def touch(P,f): # bend finger f (0..3) to meet thumb, borrowing the real F index bend
    P=P.copy();fi=FING[f+1];mc=P[fi[0]];rel=F[FING[1]]-F[5];P[fi]=mc+rel*np.array([.9,1,1]);tip=P[fi[3]]
    # thumb: borrow F thumb and stretch to the new contact point
    T=F[1:5].copy();want=tip+np.array([.12,-.2,.12]);w=np.array([0,.3,.7,1])[:,None];P[1:5]=T+(want-T[3])*w;return P
out={k:p.tolist() for k,p in E_.items() if k!='1'}
N={'1':ONE,'3':three,'4':SP,'5':five,'7':touch(SP,2),'8':touch(SP,1)}
out.update({k:np.round(p,3).tolist() for k,p in N.items()})
json.dump(out,open('hand-poses.json','w'),separators=(',',':'))
