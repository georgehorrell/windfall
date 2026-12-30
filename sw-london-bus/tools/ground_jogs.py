"""Kerb lines and the yellow lines beside them must run true: lists every sideways step of more than 5 cm within a metre, and every place a painted line doubles back, near any bus route.
python3 tools/ground_jogs.py [route ids]     (computes the carriageway as ground_bake.py does; exit code 1 when it finds any)"""
import sys,math,collections
import numpy as np, shapely
from shapely.geometry import LineString,box
import ground_bake as G
from net_common import load,xy
from shapely.prepared import prep
def back(ls):
    """a line that turns by more than 100 degrees within 0.6 m"""
    g=LineString(ls); n=int(g.length/.3)
    if n<8: return []
    c=shapely.get_coordinates(shapely.line_interpolate_point(g,np.arange(n)*g.length/n)); d=np.diff(c,axis=0); a=np.arctan2(d[:,1],d[:,0]); t=np.abs(np.angle(np.exp(1j*(a[2:]-a[:-2])))); A=lambda i,j:math.atan2(*(c[min(n-1,j)]-c[min(n-1,max(0,i))])[::-1])
    return [(*c[i+1],9.) for i in np.where(t>1.75)[0] if abs(math.remainder(A(i-8,i-2)-A(i+4,i+10),2*math.pi))<1]      # and carries on the way it came: not a corner
def fault(r,q):
    """a true step: the kerb runs straight for 2.5 m up to it, and goes on straight and parallel on another line. Otherwise (a corner, a taper, the start of a curve) None. -> size of the step"""
    g=LineString(r); s=g.project(shapely.Point(q[0],q[1])); L=g.length; ring=g.is_ring
    def leg(a,b):
        t=s+np.arange(a,b+.01,.25); t=t%L if ring else t
        if t.min()<0 or t.max()>L: return None
        c=shapely.get_coordinates(shapely.line_interpolate_point(g,t)); m=c.mean(0); d=np.linalg.svd(c-m)[2][0]; d=d*np.sign(np.dot(d,c[-1]-c[0])); return m,d,np.abs((c-m)@np.array([-d[1],d[0]])).max()
    A,B_=leg(-3.2,-.7),leg(.7,3.2)
    if A is None or B_ is None or max(A[2],B_[2])>.035 or np.dot(A[1],B_[1])<.99: return None
    d=A[1]+B_[1]; d/=np.hypot(*d); return abs(float(np.dot((B_[0]-B_[1]*1.95)-(A[0]+A[1]*1.95),[-d[1],d[0]])))
def steps(r):
    o=[]
    for q in G.jogs(r):
        z=fault(r,q); o.append((q[0],q[1],z) if z and z>.05 else (q[0],q[1],-q[2]))      # minus: part of a corner or curve, only counted
    return o
B=None
def work(k):
    global B
    if B is None: B=G.Bake()
    x0,y0=k[0]*250,k[1]*250; S,_,_=B.road((x0-32,y0-32,x0+282,y0+282)); C=box(x0,y0,x0+250,y0+250); o=[]
    if S.is_empty: return k,o
    S=S.simplify(.03); own=lambda q:x0<=q[0]<x0+250 and y0<=q[1]<y0+250
    for p in G.polys(S):
        for r in [p.exterior,*p.interiors]: o+=[('kerb',*q) for q in steps(r.coords) if own(q)]
    for ins in(.28,.42):
        for ls in shapely.get_parts(S.buffer(-ins,quad_segs=3).simplify(.03).boundary): o+=[('line',*q) for q in steps(ls.coords)+(back(ls.coords) if ls.length>14 else []) if own(q)]
    return k,o
if __name__=='__main__':
    import multiprocessing as mp
    D=load('game/data/drives.json.gz'); L={k:LineString(np.array(v['line'],float).reshape(-1,2)/10) for k,v in D.items() if len(sys.argv)<2 or k in sys.argv[1:]}
    A=shapely.union_all([g.simplify(1).buffer(14) for g in L.values()]); P=prep(A); x0,y0,x1,y1=A.bounds
    ks=[(i,j) for i in range(int(x0//250),int(x1//250)+1) for j in range(int(y0//250),int(y1//250)+1) if P.intersects(box(i*250,j*250,i*250+250,j*250+250))]; F=[]
    with mp.Pool(3) as pool:
        for k,o in pool.imap_unordered(work,ks,4): F+=[(*q,k) for q in o if P.contains(shapely.Point(q[1],q[2]))]
    soft=[q for q in F if q[3]<0]; F=[q for q in F if q[3]>0]; print(len(soft),'bends beside corners and tapers left out, sharpest %.0f cm'%(100*max([-q[3] for q in soft],default=0)))
    F.sort(key=lambda q:-q[3]); print(len(ks),'cells;',collections.Counter(q[0] for q in F),'steps')
    r68=shapely.union_all([L[k] for k in('R68-in','R68-out') if k in L]) if len(sys.argv)<2 else None
    if r68 is not None: print('of these beside the R68:',sum(r68.distance(shapely.Point(q[1],q[2]))<14 for q in F))
    for t,x,y,d,k in F[:90]:
        r,g=min(L.items(),key=lambda e:e[1].distance(shapely.Point(x,y))); print(f'  {t} {"doubles back" if d==9 else f"{d*100:.0f} cm"} at {x:.1f},{y:.1f} cell {k[0]}_{k[1]} {r} s {g.project(shapely.Point(x,y)):.0f}')
    sys.exit(1 if F else 0)
