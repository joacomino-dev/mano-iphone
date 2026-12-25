import onnx,numpy as np,os,sys
from onnx import numpy_helper as h
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def pal(w,bits,group):   # a small table of values for every `group` filters, as Core ML palettization does
    f=w.reshape(w.shape[0],-1); o=np.empty_like(f); n=2**bits
    for a in range(0,len(f),group):
        q=f[a:a+group].ravel(); c=np.quantile(q,(np.arange(n)+.5)/n); 
        for _ in range(12):
            e=(c[1:]+c[:-1])/2; j=np.searchsorted(e,q); s=np.bincount(j,q,n); m=np.bincount(j,minlength=n); c=np.where(m>0,s/np.maximum(m,1),c); c.sort()
        o[a:a+group]=c[np.searchsorted((c[1:]+c[:-1])/2,q)].reshape(f[a:a+group].shape)
    return o.reshape(w.shape)
for bits,g in ((6,64),(4,16)):
    m=onnx.load(f'{B}/m/auraface.onnx'); tot=0
    for t in m.graph.initializer:
        w=h.to_array(t)
        if w.dtype==np.float32 and w.ndim>=2 and w.size>4096:
            tot+=w.size*bits/8+np.ceil(w.shape[0]/g)*2**bits*2; t.CopyFrom(h.from_array(pal(w,bits,g).astype(np.float32),t.name))
        else: tot+=w.size*2
    onnx.save(m,f'{B}/m/aura{bits}.onnx'); print(bits,'bits -> MB',round(tot/1e6,1),flush=True)
