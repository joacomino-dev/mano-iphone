import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from load import *
T=np.array([[38.2946,51.6963],[73.5318,51.5014],[56.0252,71.7366],[41.5493,92.3655],[70.7299,92.2041]],np.float32)
def run(part,parts):
    cv2.setNumThreads(1)
    d=cv2.FaceDetectorYN.create(f'{B}/m/yunet.onnx','',(448,448),0.5,0.3,50)
    X=[];N=[];I=[];miss=0
    for j,(n,b) in enumerate(calfw()):
        if j%parts!=part: continue
        im=cv2.imdecode(np.frombuffer(b,np.uint8),1); big=cv2.resize(im,(448,448),interpolation=cv2.INTER_CUBIC)
        r=d.detect(big)[1]
        if r is None: miss+=1; continue
        f=min(r,key=lambda a:abs(a[0]+a[2]/2-224)+abs(a[1]+a[3]/2-224)-60*a[14])
        p=f[4:14].reshape(5,2)/2
        M,_=cv2.estimateAffinePartial2D(p.astype(np.float32),T,method=cv2.LMEDS)
        if M is None: miss+=1; continue
        X.append(cv2.warpAffine(im,M,(112,112))); a,i=name(n); N.append(a);I.append(i)
    np.savez(f'{B}/emb/cal{part}.npz',x=np.stack(X),n=np.array(N),i=np.array(I)); print(part,len(X),'sin cara',miss)
run(int(sys.argv[1]),4)
