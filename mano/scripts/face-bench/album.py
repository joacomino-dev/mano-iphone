# One person, a few examples, a library: how many of their faces are missed, how many strangers are covered.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def setup(m):
    i,e=emb(m); y=ids[i]; k=kinds[i]
    u,c=np.unique(y[k==0],return_counts=True); T=u[c>=10]
    r=np.random.default_rng(7); T=r.permutation(T); tune,test=T[:60],T[60:]
    other=np.setdiff1d(np.unique(y),T); other=r.permutation(other); co=set(other[:600]); st=set(other[600:])
    C=np.flatnonzero([a in co for a in y])[:2500]; R=np.flatnonzero([a in st for a in y]); R=r.permutation(R)[:12000]
    return i,e,y,k,tune,test,C,R
def dup(e,a,b): return (e[a]@e[b].T).max(1)>0.93
def scores(e,P,Q,C,how,N=None):
    p=e[P]; q=e[Q]; S=q@p.T
    if how=='max': return S.max(1)
    if how=='centro': c=p.mean(0); return q@(c/np.linalg.norm(c))
    if how=='top3': return np.sort(S,1)[:,-3:].mean(1)
    c=p.mean(0); c/=np.linalg.norm(c)
    if how=='norma':  # compares with how much each photo looks like everybody else
        a=np.sort(q@e[C].T,1)[:,-100:]; b=np.sort(e[C]@c)[-100:]; s=q@c
        return .5*((s-a.mean(1))/a.std(1)+(s-b.mean())/b.std())
    if how=='propio':  # a small linear classifier for this person, against the rest of the library
        n=e[C] if N is None or not len(N) else np.concatenate([e[C],np.repeat(e[N],10,0)]); mu=n.mean(0); d=n-mu
        W=d.T@d/len(d); W=W+np.eye(len(W))*np.trace(W)/len(W)*1.0; w=np.linalg.solve(W,p.mean(0)-mu); b=(n-mu)@w
        return ((q-mu)@w-b.mean())/b.std()
def run(m,K,hows,seeds=2):
    i,e,y,k,tune,test,C,R=setup(m); out={}
    for how in hows:
        res=[]
        for who,part in ((tune,0),(test,1)):
            for t in who:
                for s in range(seeds):
                    r=np.random.default_rng(100*s+t); f=np.flatnonzero((y==t)&(k==0)); P=r.permutation(f)[:K]
                    Q=np.setdiff1d(np.flatnonzero(y==t),P); Q=Q[~dup(e,Q,P)]
                    if len(Q)<3: continue
                    a=scores(e,P,Q,C,how); b=scores(e,P,R,C,how); res.append((part,a,k[Q],b))
        neg=np.sort(np.concatenate([b for p,_,_,b in res if p==0]))[::-1]
        for per in (1e-2,1e-3,1e-4):
            th=neg[int(per*len(neg))]; te=[(a,kk,b) for p,a,kk,b in res if p==1]
            miss=lambda j:100*np.mean(np.concatenate([a[kk==j]<th for a,kk,b in te])) 
            fa=1000*np.mean(np.concatenate([b>=th for a,kk,b in te])); per_person=[np.mean(a<th) for a,kk,b in te]
            out[(how,per)]=(miss(0),miss(1),miss(2),fa,100*np.mean(np.array(per_person)>.1))
    print(f'== {m}, {K} ejemplos | se escapan % (frente, perfil, edad) | ajenas tapadas por 1.000 | personas con mas de un 10% de fallos')
    for (h,p),v in out.items(): print(f'{h:7} obj {p*1000:5.1f}/1000: {v[0]:5.1f} {v[1]:5.1f} {v[2]:5.1f} | {v[3]:6.2f} | {v[4]:4.0f}%',flush=True)
if __name__=='__main__': run(sys.argv[1],int(sys.argv[2]),sys.argv[3].split(','))
