import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
N=[];K=[];I=[];X=[];sz={}
for k,(d,g) in enumerate((('lfw',tar('lfw')),('cplfw',tar('cplfw')),('calfw',calfw()))):
    c=0
    for n,b in g:
        im=cv2.imdecode(np.frombuffer(b,np.uint8),cv2.IMREAD_COLOR)
        sz[(d,im.shape)]=sz.get((d,im.shape),0)+1
        if im.shape[:2]!=(112,112): im=cv2.resize(im,(112,112),interpolation=cv2.INTER_AREA)
        p,i=name(n); N.append(p);I.append(i);K.append(k);X.append(im);c+=1
    print(d,c,flush=True)
np.savez(f'{B}/emb/faces.npz',x=np.stack(X),n=np.array(N),k=np.array(K),i=np.array(I)); print(sz)
n=np.array(N);k=np.array(K); s=[set(n[k==j]) for j in range(3)]; print([len(a) for a in s],len(s[0]&s[1]),len(s[0]&s[2]))
c=np.unique(n[k==0],return_counts=True)[1]; print('lfw >=10:',(c>=10).sum(),'>=20:',(c>=20).sum())
