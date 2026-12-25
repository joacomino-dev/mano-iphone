import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from lib import *
i,e=emb(sys.argv[1]); n=len(i)
with open(sys.argv[2],'wb') as f: f.write(np.int32(n).tobytes()); f.write(ids[i].astype(np.int32).tobytes()); f.write(kinds[i].astype(np.uint8).tobytes()); f.write(e.astype(np.float32).tobytes())
print(n)
