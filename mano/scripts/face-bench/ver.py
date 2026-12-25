import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def pairs(i,e,k,seed=0):
    m=kinds[i]==k if k is not None else np.ones(len(i),bool); y=ids[i][m]; f=e[m]
    # genuine: same person inside the set; impostor: random 40M pairs
    g=[]
    o=np.argsort(y); y=y[o]; f=f[o]; s=np.r_[0,np.flatnonzero(np.diff(y))+1,len(y)]
    for a,b in zip(s[:-1],s[1:]):
        if b-a>1:
            q=f[a:b][:30]; S=q@q.T; g.append(S[np.triu_indices(len(q),1)])
    g=np.concatenate(g); r=np.random.default_rng(seed); n=min(len(f),9000); p=r.permutation(len(f))[:n]; S=f[p]@f[p].T; d=y[p][:,None]!=y[p][None]; iu=np.triu(d,1); return g,S[iu]
for m in sys.argv[1:]:
    i,e=emb(m)
    for k,t in ((0,'frente (LFW)'),(1,'perfil (CPLFW)'),(2,'edad (CALFW)')):
        g,n=pairs(i,e,k); n=np.sort(n)[::-1]; out=[]
        for f in (1e-3,1e-4,1e-5,1e-6):
            th=n[int(f*len(n))]; out.append(f'{100*(g>=th).mean():.1f}')
        print(f'{m:9} {t:15} parejas {len(g)}/{len(n)//1000}k  acierta a 1/mil,1/10mil,1/100mil,1/millon:',out,flush=True)
