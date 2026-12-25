# Faces seen at N px (or by a compressed model) against 5 sharp examples from the original model.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
def var(m,v):
    a=[np.load(f) for f in sorted(glob.glob(f'{B}/emb/{m}{v}-?.npz'))]; i=np.concatenate([q['i'] for q in a]); e=np.concatenate([q['e'] for q in a]); e=e/np.linalg.norm(e,axis=1,keepdims=True); o=np.argsort(i); return i[o],e[o]
base,vs=sys.argv[1],sys.argv[2:]
i0,e0=emb(base); y=ids[i0]; k=kinds[i0]
for v in vs:
    m,p=(v.split(':')+[''])[:2] if ':' in v else (base,v)
    i,e=var(m,p); r=np.random.default_rng(2); T=np.unique(ids[i]); G=[];used=set()
    iset=set(i)
    for t in T:
        f=[a for a in np.flatnonzero((y==t)&(k==0)) if i0[a] not in iset]; f=r.permutation(f)[:5]; g=e0[f].mean(0) if len(f) else np.zeros(e0.shape[1]); G.append(g/(np.linalg.norm(g)+1e-9))
    G=np.array(G); ok=np.linalg.norm(G,axis=1)>0; G=G[ok]; T=T[ok]; S=e@G.T; own=ids[i][:,None]==T[None]; n=np.sort(S[~own])[::-1]
    fid=''
    if m!=base or p=='px112': q=np.searchsorted(i0,i); fid=f' parecido con el original {np.mean((e*e0[q]).sum(1)):.4f}'
    print(f'{base}<-{v:12} caras {own.any(1).sum()} personas {len(T)} acierta a 1/1000: {100*(S[own]>=n[int(1e-3*len(n))]).mean():.1f}%  a 1/10000: {100*(S[own]>=n[int(1e-4*len(n))]).mean():.1f}%{fid}',flush=True)
