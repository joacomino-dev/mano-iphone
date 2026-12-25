import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from album import *
import cv2
m=sys.argv[1]; i,e,y,k,tune,test,C,R=setup(m); X=z['x']; T=np.concatenate([tune,test])
base=[];rows=[]
for t in T:
    f=np.flatnonzero((y==t)&(k==0)); P=np.random.default_rng(t).permutation(f)[:5]; Q=np.setdiff1d(np.flatnonzero(y==t),P)
    s=scores(e,P,Q,C,'norma'); b=scores(e,P,R[:6000],C,'norma'); base.append(b); rows+=[(a,q,P) for a,q in zip(s,Q)]
th=np.sort(np.concatenate(base))[::-1][int(1e-2*sum(map(len,base)))]
rows=sorted([r for r in rows if r[0]<th],key=lambda r:r[0]); print(len(rows),'fallos de',sum(1 for t in T for _ in np.flatnonzero(y==t)),'por tipo',[sum(k[q]==j for _,q,_ in rows) for j in range(3)])
cell=[]
for a,q,P in rows[:48]:
    h=np.hstack([X[i[p]] for p in P[:3]]+[np.full((112,4,3),(0,0,255),np.uint8),X[i[q]]]); cv2.putText(h,'FPE'[k[q]]+f'{a:.1f}',(344,108),0,.45,(0,255,255),1); cell.append(np.hstack([h,np.full((112,10,3),255,np.uint8)]))
while len(cell)%3: cell.append(np.zeros_like(cell[0]))
cv2.imwrite(f'{B}/emb/missed-{m}.png',np.vstack([np.hstack(cell[a:a+3]) for a in range(0,len(cell),3)]))
