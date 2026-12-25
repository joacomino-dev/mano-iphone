# How much of the identity survives each way of covering a face.
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
import cv2,onnxruntime as o
model=sys.argv[1]; X=z['x']
op=o.SessionOptions(); op.intra_op_num_threads=1; op.log_severity_level=3
s=o.InferenceSession(f'{B}/m/{model}.onnx',op,providers=['CPUExecutionProvider']); nm=s.get_inputs()[0].name
def E(ims):
    r=[]
    for im in ims:
        a=im.transpose(2,0,1).astype(np.float32) if model=='sface' else (im[:,:,::-1].transpose(2,0,1).astype(np.float32)-127.5)/127.5
        r.append(s.run(None,{nm:a[None]})[0][0])
    r=np.array(r); return r/np.linalg.norm(r,axis=1,keepdims=True)
def bar(im,h,w=1.0):  # eyes sit at (38,51.7) and (73.5,51.5): distance 35
    q=im.copy(); H=int(35*h); W=int(35*1.9*w); q[51-H//2:51+H-H//2,max(0,56-W//2):56+W//2]=0; return q
def pix(im,n):  # n blocks across the face, which is about 75 px wide here
    m=max(1,round(112*n/75)); return cv2.resize(cv2.resize(im,(m,m),interpolation=cv2.INTER_AREA),(112,112),interpolation=cv2.INTER_NEAREST)
W={'sin tapar':lambda a:a,'franja fina (0,55)':lambda a:bar(a,.55),'franja ancha (0,9)':lambda a:bar(a,.9),'pixel 16 cuadros':lambda a:pix(a,16),'pixel 10 cuadros':lambda a:pix(a,10),'pixel 7 cuadros':lambda a:pix(a,7),'pixel 5 cuadros':lambda a:pix(a,5),'desenfoque fuerte':lambda a:cv2.GaussianBlur(a,(0,0),11)}
r=np.random.default_rng(3); y=ids; u,c=np.unique(y[kinds==0],return_counts=True); T=u[c>=10][::2]
g=[];pr=[];lab=[]
for t in T:
    f=r.permutation(np.flatnonzero((y==t)&(kinds==0)))[:7]; g.append(f[:5]); pr+=list(f[5:]); lab+=[t]*len(f[5:])
lab=np.array(lab); own=lab[:,None]==T[None]
def soft(im,n):
    m=max(1,round(112*n/75)); return cv2.resize(cv2.resize(im,(m,m),interpolation=cv2.INTER_AREA),(112,112),interpolation=cv2.INTER_CUBIC)
V={f'pixel {n} cuadros':(lambda a,n=n:soft(a,n)) for n in (16,10,7,5)}
V['franja fina']=lambda a:bar(a,.55); V['franja ancha']=lambda a:bar(a,.9)
k0=sys.argv[2].split(',')
for k,f in list(V.items())[int(k0[0]):int(k0[1])]:
    G=E([f(X[i]) for i in np.concatenate(g)]).reshape(len(T),5,-1).mean(1); G/=np.linalg.norm(G,axis=1,keepdims=True)
    S=E([f(X[i]) for i in pr])@G.T; print(f'atacante preparado, {k:16} acierta entre {len(T)} personas: {100*(S.argmax(1)==own.argmax(1)).mean():5.1f}%  (al azar {100/len(T):.1f}%)',flush=True)
