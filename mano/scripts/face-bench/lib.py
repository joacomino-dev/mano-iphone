import numpy as np,os,glob
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
z=np.load(f'{B}/emb/all.npz'); names=z['n']; kinds=z['k']
_,ids=np.unique(names,return_inverse=True)
def emb(m):
    if m=='fusion':
        a,x=emb('sface'); b,w=emb('auraface'); c=np.intersect1d(a,b); return c,np.hstack([x[np.isin(a,c)],w[np.isin(b,c)]])/np.sqrt(2)
    fs=sorted(glob.glob(f'{B}/emb/{m}-?.npz')+glob.glob(f'{B}/emb/{m}x-?.npz'))
    a=[np.load(f) for f in fs]; i=np.concatenate([q['i'] for q in a]); e=np.concatenate([q['e'] for q in a]).astype(np.float32)
    e/=np.linalg.norm(e,axis=1,keepdims=True)+1e-9
    o=np.argsort(i); i,e=i[o],e[o]
    if os.path.exists(f'{B}/emb/common.npy'): m=np.isin(i,np.load(f'{B}/emb/common.npy')); i,e=i[m],e[m]
    return i,e
