# The product loop: 5 examples, then short questions. A library with 40 recurring people plus passers-by.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from album import *
model=sys.argv[1]; asks=[int(a) for a in sys.argv[2].split(',')]; K=int(sys.argv[3]) if len(sys.argv)>3 else 5; LIM=int(sys.argv[4]) if len(sys.argv)>4 else 99
ALT=len(sys.argv)>5
i,e,y,k,tune,test,C,R=setup(model); big=np.concatenate([tune,test])
CE=e[C]; 
def cohort(q): a=np.sort(q@CE.T,1)[:,-100:]; return a.mean(1),a.std(1)
def score(L,mL,sL,p,n):   # p, n: rows known to be / not to be this person
    q=e[p]; S=e[L]@q.T; t=np.sort(S,1)[:,-min(3,len(p)):].mean(1); c=q.mean(0); c/=np.linalg.norm(c); s=.5*t+.5*(e[L]@c)
    b=np.sort(CE@c)[-100:]; z=.5*((s-mL)/sL+(s-b.mean())/b.std())
    if len(n):  # a face closer to a "No" than to every "Yes" is held back
        d=(e[L]@e[n].T).max(1)-S.max(1); z=z-6*np.clip(d+.05,0,None)*(1/ sL.mean())*.25
    return z
def life(t,seed,hi,lo):
    r=np.random.default_rng(1000*seed+t); f=np.flatnonzero((y==t)&(k==0)); P=list(r.permutation(f)[:K])
    own=np.setdiff1d(np.flatnonzero(y==t),P); own=own[~dup(e,own,P)]
    rec=r.permutation(big[big!=t])[:40]; rec=np.concatenate([r.permutation(np.flatnonzero(y==a))[:60] for a in rec])
    L=np.concatenate([own,rec,r.permutation(R)[:3000]]); T=y[L]==t; mL,sL=cohort(e[L])
    yes=list(P); no=[]; asked={}; out=[]; nq=0
    for goal in asks:
        while nq<goal:
            z=score(L,mL,sL,yes,no); free=np.array([j not in asked for j in range(len(L))])
            sure=L[(z>=hi+1)&free]; z=score(L,mL,sL,yes+list(sure[:40]),no) if len(sure) else z
            if ALT and nq%2:   # the best of those left outside: this is where a missed face hides
                band=np.flatnonzero(free&(z<lo)); j=band[np.argmax(z[band])]
            else:
                band=np.flatnonzero(free&(z>=lo)&(z<hi+.7))
                if not len(band): band=np.flatnonzero(free&(z<lo))
                j=band[np.argmin(np.abs(z[band]-(lo+hi)/2))]
            asked[j]=T[j]; (yes if T[j] else no).append(L[j]); nq+=1
        z=score(L,mL,sL,yes,no); sure=L[(z>=hi+1)]; z=score(L,mL,sL,yes+list(sure[:40]),no) if len(sure) else z
        for j,a in asked.items(): z[j]=99 if a else -99
        out.append((z,T,k[L],nq,y[L]))
    return out
def table(rs,a,lo,hi):
    m=[[],[],[]]; fa=[]; dou=[]; bad=[]; worst=[]
    for r in rs:
        z,T,kk,nq,yy=r[a]
        for j in range(3): m[j].append(z[T&(kk==j)]<lo)
        F=(~T)&(z>=lo); fa.append(1000*F.sum()/(~T).sum()); dou.append(((z>=lo)&(z<hi)).sum()); bad.append((z[T]<lo).mean()>.05)
        worst.append(max(np.unique(yy[F],return_counts=True)[1]) if F.any() else 0)
    al=np.concatenate([np.concatenate(x) for x in m])
    return [100*np.concatenate(x).mean() for x in m]+[100*al.mean(),np.mean(fa),np.mean(dou),100*np.mean(bad),np.mean([r[a][3] for r in rs]),np.percentile(worst,90)]
if __name__=='__main__':
    z0=[life(t,0,99,98)[0] for t in tune[:40]] if False else None
    save=asks; 
    # limits come only from the tuning people, without questions
    globals()['asks']=[0]; base=[life(t,0,1e9,1e9)[0] for t in tune[:LIM]]; neg=np.sort(np.concatenate([z[~T] for z,T,_,_,_ in base]))[::-1]
    hi=neg[int(1e-4*len(neg))]; lims={p:neg[int(p*len(neg))] for p in (1e-3,3e-3,1e-2)}; globals()['asks']=save
    rs=[life(t,s,hi,lims[1e-2]) for t in test[:LIM] for s in (0,)]
    print(f'== {model} {"rescate" if ALT else "centro"} {K} ejemplos, {len(rs)} personas | se escapan % frente perfil edad TOTAL | ajenas/1000 | dudosas | personas con >5% | preguntas hechas | p90 de la persona mas confundida')
    for a,q in enumerate(asks):
        for p,lo in lims.items(): v=table(rs,a,lo,hi); print(f'preg {q:3} limite {p*1000:4.0f}/1000: '+' '.join(f'{x:5.1f}' for x in v[:4])+f' | {v[4]:5.2f} | {v[5]:5.1f} | {v[6]:3.0f}% | {v[7]:4.1f} | {v[8]:.0f}',flush=True)
