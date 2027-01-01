"""net_zebra.py: bus lines and traffic lanes past the refuge on the zebra in Stanley Road, Teddington (33 and 281, STANLEY_RD in net_kerbs.py): each keeps WANT metres from the middle of the road beside the refuge. Late step on the net; a second run does nothing."""
import json,gzip,math,os,numpy as np
from scipy.ndimage import gaussian_filter1d,maximum_filter1d
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
X,Y,H=-883.1,-112.09,2.32; WANT,FULL,TAPER=2.25,6.,22.      # at least that far for FULL metres on either side of the zebra, eased out over TAPER
C,S=math.cos(H),math.sin(H)
def shift(P,off):
    """points moved across the road; None if nothing is left to do. off: measured middle of the road is the zebra's own middle"""
    u=(P[:,0]-X)*C+(P[:,1]-Y)*S; v=-(P[:,0]-X)*S+(P[:,1]-Y)*C; n=(np.abs(u)<FULL+TAPER)&(np.abs(v)<5)
    if n.sum()<2: return None
    near=np.where(n)[0]; o=near[np.argsort(u[near])]; g=np.arange(-FULL-TAPER,FULL+TAPER+.1,.5); y=np.interp(g,u[o],v[o]); sg=math.copysign(1,np.interp(0,g,y))
    need=np.where(np.abs(g)<FULL,np.maximum(0,off-sg*y),0)      # only where the line runs closer than that
    if need.max()<.15: return None
    need=gaussian_filter1d(maximum_filter1d(need,13),9); w=np.where(n,np.interp(u,g,need),0)*sg; print('   moved up to %.2f m'%need.max()); return P+np.c_[-S*w,C*w]
if __name__=='__main__':
    D=rd('drives.json.gz'); n=0
    for id in('33-in','33-out','281-in','281-out'):
        P=np.array(D[id]['line'],float).reshape(-1,2)/10; Q=shift(P,WANT)
        if Q is not None: D[id]['line']=[round(float(z)*10) for z in Q.ravel()]; n+=1; print(id)
    if n: wr('drives.json.gz',D)
    f='net/t_-1_-1.json.gz'; T=rd(f); k=0
    for l in T['lanes']:
        if l[0] not in(5859,5860): continue
        P=np.cumsum(np.array(l[8],float).reshape(-1,2),0)/10; a=np.hypot(*np.diff(P,axis=0).T); c=np.r_[0,np.cumsum(a)]; u=np.unique(np.r_[c,np.arange(0,c[-1],4.)]); P=np.c_[np.interp(u,c,P[:,0]),np.interp(u,c,P[:,1])]; Q=shift(P,WANT-.1)
        if Q is None: continue
        q=[round(float(z)*10) for z in Q.ravel()]; l[8]=q[:2]+[q[i]-q[i-2] for i in range(2,len(q))]; k+=1; print('lane',l[0],l[10:])
    if k: wr(f,T)
    m=[o for c in T['furn'] for o in c[2] if o[0]=='lamp' and math.dist(o[1:3],(-876.78,-112.28))<.1]      # the lamp post beside it, .35 m further back: mirrors pass closer now
    for o in m: o[1],o[2]=round(o[1]+.35*S,2),round(o[2]-.35*C,2); print('lamp',o)
    if m: wr(f,T)
