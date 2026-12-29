"""Room beside the bus body on the driven lines in the measured part of the R68: python3 tools/net_clear.py [least metres, .45]
Lists refuges closer than that on any route, and places where the kerb is (bus stops, junction turns and the ends of the lines apart)."""
import sys
from net_common import *
from net_drives import *
def main(least=.45):
    W=World(); junctions(W); D=load('game/data/drives.json.gz'); v=W.sv; bad=0; P=v.P[:,:2]; T=STRtree([Point(*p) for p in P])
    for id,r in D.items():
        Q,_=resample(xy(r['line'])); H=sweep(Q); X,Y,_=body(Q,H); near=np.where(shapely.distance(shapely.LineString(P[4600:6140]),shapely.points(Q))<9)[0]
        if len(near)<20: continue
        st=[z/10 for z in r['stops']]; ds=np.r_[0,np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]; pts=shapely.points(X[near].ravel(),Y[near].ravel())
        for q in v.isl:
            d=shapely.distance(q['poly'],pts).min()
            if d<9: print(f'{id:8} refuge {q["s"]:5} {d:5.2f}'+('  <<<' if d<least else '')); bad+=d<least
        b=(X[near].min()-5,Y[near].min()-5,X[near].max()+5,Y[near].max()+5); R=road(W,b); E=R.boundary; shapely.prepare(E); g=shapely.distance(E,pts).reshape(len(near),-1); ins=shapely.contains_xy(R,X[near].ravel(),Y[near].ravel()).reshape(g.shape); g=np.where(ins,g,-g).min(1)
        run=None
        for k,i in enumerate(near):
            low=g[k]<least and min(abs(ds[i]-z) for z in st)>32; s=v.L.project(Point(Q[i])) if low else 0
            if low: run=[s,s,g[k]] if run is None else [min(run[0],s),max(run[1],s),min(run[2],g[k])]
            elif run is not None:
                if run[1]-run[0]>=1: print(f'{id:8} kerb   {run[0]:.0f}-{run[1]:.0f} {run[2]:5.2f}')
                run=None
    print(bad,'refuges too close'); return bad
if __name__=='__main__': sys.exit(main(*map(float,sys.argv[1:]))>0)
