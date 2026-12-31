"""Drives a 5.6 m wheelbase along every driven line over the baked ground and lists where a wheel (1.2 m each side) leaves the carriageway.
python3 tools/ground_check.py [route prefix]"""
import gzip,json,os,sys
import numpy as np
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
D=json.load(gzip.open('game/data/drives.json.gz')); R={}
def ras(cx,cy):
    if (cx,cy) not in R:
        f=f'game/data/ground/{cx}_{cy}.bin.gz'; R[cx,cy]=None
        if os.path.exists(f):
            b=gzip.open(f).read(); h=np.frombuffer(b[:44],'<u4'); assert h[0]==0x32444E47,f; e=len(b)-int(h[9]); R[cx,cy]=np.frombuffer(b[e-250000:e],'u1').reshape(500,500)
    return R[cx,cy]
def kind(x,y):
    cx,cy=int(x//250),int(y//250); r=ras(cx,cy); return -1 if r is None else int(r[int((y-cy*250)*2),int((x-cx*250)*2)])
for k,d in D.items():
    if len(sys.argv)>1 and not k.startswith(sys.argv[1]): continue
    p=np.array(d['line'],float).reshape(-1,2)/10; s=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; at=lambda q:np.array([np.interp(q,s,p[:,0]),np.interp(q,s,p[:,1])])
    bad=[];n=0
    for q in np.arange(0,s[-1]-6,1.):
        a,b=at(q),at(q+5.6); u=(b-a)/(np.hypot(*(b-a))or 1); v=np.array([-u[1],u[0]])*1.2; n+=1
        w=[kind(*(c+g*v)) for c in(a,b) for g in(1,-1)]
        if max(w)>1 or min(w)<0: bad.append((q,w))
    runs=[]
    for q,w in bad:
        if runs and q-runs[-1][1]<4: runs[-1][1]=q; runs[-1][2]+=1
        else: runs.append([q,q,1,w])
    print(k,f'{len(bad)}/{n} m off,',len(runs),'places',[(int(a),int(b),c,w) for a,b,c,w in sorted(runs,key=lambda r:-r[2])[:12]])
