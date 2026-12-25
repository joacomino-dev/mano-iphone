# Does one side-view example among the five rescue the other side views?
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from album import *
m=sys.argv[1]; i,e,y,k,tune,test,C,R=setup(m)
def sc(P,Q,how):
    if how!='mezcla': return scores(e,P,Q,C,how)
    q=e[Q]; S=q@e[P].T; a=np.sort(q@e[C].T,1)[:,-100:]; b=np.sort(e[C]@e[P].T,0)[-100:]   # each example on its own scale, keep the best
    return (.5*((S-a.mean(1)[:,None])/a.std(1)[:,None]+(S-b.mean(0))/b.std(0))).max(1)
for how in ('norma','mezcla'):
    for side in (0,1):
        res=[]
        for part,who in ((0,tune),(1,test)):
            for t in who:
                f=np.flatnonzero((y==t)&(k==0)); p=np.flatnonzero((y==t)&(k==1))
                if len(p)<2: continue
                for s in range(len(p)):   # every side view takes its turn as the example
                    P=np.r_[np.random.default_rng(t).permutation(f)[:5-side],p[[s]] if side else []].astype(int); Q=np.setdiff1d(np.flatnonzero(y==t),np.r_[P,p[s]]); Q=Q[~dup(e,Q,P)]
                    res.append((part,sc(P,Q,how),k[Q],sc(P,R[:5000],how)))
        neg=np.sort(np.concatenate([b for q,_,_,b in res if q==0]))[::-1]; o=[]
        for per in (1e-2,3e-3,1e-3):
            th=neg[int(per*len(neg))]; te=[r for r in res if r[0]==1]; o.append(' '.join(f'{100*np.mean(np.concatenate([a[kk==j]<th for _,a,kk,_ in te])):5.1f}' for j in range(3)))
        print(f'{m:8} {how:6} ejemplos de perfil: {side} | frente perfil edad a 10/1000: {o[0]} | 3/1000: {o[1]} | 1/1000: {o[2]} | casos de perfil {sum((r[2]==1).sum() for r in res if r[0]==1)}',flush=True)
