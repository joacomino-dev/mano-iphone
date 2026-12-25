import sys,os,time,numpy as np,cv2,onnxruntime as o
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
model,part,parts,var=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),(sys.argv[4] if len(sys.argv)>4 else '')
z=np.load(f'{B}/emb/all.npz'); X=z['x']; n=z['n']; k=z['k']
u,c=np.unique(n[k==0],return_counts=True); big=set(u[c>=10])
order=np.argsort([0 if a in big else 1 for a in n],kind='stable')   # first the people the album test needs
idx=order[part::parts]
if var.startswith('px'): r=np.random.default_rng(1); keep=set(r.permutation(np.flatnonzero(np.isin(n,list(big))&(k==0)))[:900]); idx=np.array(sorted(keep))[part::parts]
if var.startswith('x'): idx=np.concatenate([np.load(f'{B}/emb/extra1.npy'),np.load(f'{B}/emb/extra2.npy')])[part::parts]
op=o.SessionOptions(); op.intra_op_num_threads=1; op.inter_op_num_threads=1; op.log_severity_level=3
P={'aura6':f'{B}/m/aura6.onnx','aura4':f'{B}/m/aura4.onnx','sface':f'{B}/m/sface.onnx','auraface':f'{B}/m/auraface.onnx','mfn':f'{B}/q/x/mobile_facenet-onnx-float/face_recognizer_onnx/face_recognizer.onnx'}[model]
s=o.InferenceSession(P,op,providers=['CPUExecutionProvider'])
def prep(im):
    if var.startswith('px'):
        w=int(var[2:]); im=cv2.resize(cv2.resize(im,(w,w),interpolation=cv2.INTER_AREA),(112,112),interpolation=cv2.INTER_CUBIC)
    if model=='sface': return im.transpose(2,0,1).astype(np.float32)
    r=im[:,:,::-1].transpose(2,0,1).astype(np.float32)
    return r/255 if model=='mfn' else (r-127.5)/127.5
E=[];t=time.time();out=f'{B}/emb/{model}{var}-{part}.npz'
step=2 if model=='mfn' else 1 if model=='sface' else 8
for a in range(0,len(idx),step):
    j=idx[a:a+step]; x=np.stack([prep(X[i]) for i in j])
    if model=='mfn':
        y=x if len(x)==2 else np.concatenate([x,x]); e=s.run(['embeddings'],{'img1':y[:1],'img2':y[1:]})[0][:len(x)]
    else: e=s.run(None,{s.get_inputs()[0].name:x})[0]
    E.append(e)
    if model=='auraface' and a%800==0 and a: np.savez(out,i=idx[:a+step],e=np.concatenate(E))
np.savez(out,i=idx,e=np.concatenate(E)); print(model,var,part,len(idx),round(time.time()-t),'s',flush=True)
