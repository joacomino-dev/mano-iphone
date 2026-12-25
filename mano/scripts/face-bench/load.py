import tarfile,io,re,numpy as np,cv2,sys,os
B=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def name(f):
    f=os.path.basename(f).rsplit('.',1)[0]; m=re.match(r'(.+)_(\d+)$',f); return (m.group(1),int(m.group(2))) if m else (f,0)
def tar(d):
    for s in sorted(os.listdir(f'{B}/d/{d}')):
        t=tarfile.open(f'{B}/d/{d}/{s}')
        for m in t:
            if m.isfile() and m.name.endswith('.jpg'): yield m.name,t.extractfile(m).read()
def calfw():
    import pyarrow.parquet as pq
    f=pq.ParquetFile(f'{B}/d/calfw/aligned.parquet')
    for b in f.iter_batches(500):
        for r in b.to_pylist():
            i=r['image']; yield r.get('source_filename') or r.get('file_name') or i['path'],i['bytes']
