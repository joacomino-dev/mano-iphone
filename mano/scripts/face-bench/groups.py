# Automatic groups in a library: 40 recurring people plus passers-by. Are they pure, are they whole?
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from album import *
from scipy.cluster.hierarchy import linkage,fcluster
from scipy.spatial.distance import pdist
m=sys.argv[1]; i,e,y,k,tune,test,C,R=setup(m); big=np.concatenate([tune,test]); W=[]
for lib in range(3):
    r=np.random.default_rng(lib); P=r.permutation(big)[:40]; L=np.concatenate([r.permutation(np.flatnonzero(y==a))[:60] for a in P]+[r.permutation(R)[:1200]]); W.append((L,P,linkage(pdist(e[L].astype(np.float32),'cosine'),'average')))
print(f'== {m}: corte | grupos con 2+ personas mezcladas % | cara ajena dentro del grupo % | trozos por persona | % de la persona en su grupo mayor | grupos (4+) de gente de paso')
for cut in [float(a) for a in sys.argv[2].split(',')]:
    mix=[];alien=[];pieces=[];share=[];junk=[]
    for L,P,Z in W:
        g=fcluster(Z,cut,'distance'); yy=y[L]
        for c in np.unique(g):
            q=yy[g==c]
            if len(q)<4: continue
            u,n=np.unique(q,return_counts=True); mix.append(n.max()/len(q)<.9); alien.append((len(q)-n.max(),len(q))); junk.append(u[n.argmax()] not in P)
        for a in P:
            q=g[yy==a]; n=np.unique(q,return_counts=True)[1]; pieces.append((n>=4).sum()); share.append(n.max()/len(q))
    al=np.array(alien); print(f'{cut:.2f} | {100*np.mean(mix):5.1f} | {100*al[:,0].sum()/al[:,1].sum():5.2f} | {np.mean(pieces):.2f} | {100*np.mean(share):5.1f} | {np.sum(junk)/3:.1f}',flush=True)
