"""net_stay.py [name...]: places where the bus line crossed from one lane to its neighbour inside a junction. The line is laid along the lanes of STAY between two points and eased by the same swept-body rule as in net_drives.py. Late step on the net (after net_refit.py); a second run does nothing."""
import json,gzip,glob,os,sys,math,numpy as np,shapely,shapely.ops
from shapely.geometry import LineString,Point
from scipy.ndimage import gaussian_filter1d
import net_drives as N
from net_common import *
G=ROOT+'/game/data/'; rd=lambda f:json.load(gzip.open(f))
ALL=('33-in','R68-out','65-in','371-in')
# name: routes, lanes in order, first and last point of the stretch, room wanted beside the body, shift of the lane line to the left, metres before and after in which the old line may ease
STAY={'eton_paradise':(ALL,[3472,(1965.3,3357.5),(1965.2,3353.2),(1963.2,3349.2),(1959,3345.8),4651],(1916,3428),(1949,3341.3),.33,0.,14,14),       # both lanes of Eton Street turn right side by side; the left one runs on into what the 2008 air photo shows as the bus lane of Paradise Road
      'paradise_hill':(ALL,[3399,6055],(1841.6,3277),(1796,3238),.35,0.,1,1),
      'a316_2500':(('R68-out',),[6583,(2669,4053.6),(2661.5,4050.6)],(2684,4063.6),(2661.5,4050.6),.2,0.,14,14),
      'bridge_in':(('R68-in',),[8172,8162],(-886.5,-3042.5),(-878.6,-3014.5),.3,0.,1,1),
      'pocket_12526':(('33-in',),[5884,5888,6172,5882],(-640,-435),(-671,-409),.3,0.,14,14)}
if os.environ.get('OLD12526'): del STAY['pocket_12526']      # the line of 57 at that place, for comparison
POLE=(2531.58,3120.53,2530.93,3120.78)      # Kings Road: the pole, and the point on the line beside it
BLACK=(79,9)      # signals on black posts: The Quadrant, Richmond station, and Hill Street (Mapillary 807713600169013, 2813528755438357)
MOVES=[('R68-out',(3718,4377.2),(3714.9,4362.4),-1),('33-in',(-628.8,-440.9),(-641.6,-435.3),-1)]      # changes of lane for the driver: route, where it leaves the old lane, where it is in the new one, 1 left -1 right
if os.environ.get('OLD12526'): MOVES.pop()
GAP=12
SIDE={'eton_paradise':(3473,-.4,14)}       # the lane beside it: metres to the left at its end, length over which it gets there
MOVE={'a316_2500':(8123,[(2669.8,4058.5),(2666.3,4056.5)])}       # a stub of the map between two junction points, drawn a lane's width beside the bus
CUT=[(5888,5885)]       # Broad Street into Hampton Road, Teddington: the right-hand lane is marked right only, the left one straight on (Mapillary 158351546131992, Commons 152653288)
def wr(f,o): b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(f) and os.remove(f); open(f,'wb').write(b)
def join(a):
    o=[]
    for i,q in enumerate(a):      # a drawn point takes the place of the lane ends within 6 m of it
        near=[p for j in(i-1,i+1) if 0<=j<len(a) and len(a[j])==1 for p in a[j]] if len(q)>1 else []
        o+=[p for p in q if all(math.dist(p,r)>6 for r in near)]
    return np.array(o)
def relax(F,T0,lock,room):
    n=len(T0); CS=N.smooth(T0,np.ones(n),30.,30.); hr=N.head(CS,3); turn=np.abs(np.angle(np.exp(1j*(hr-np.roll(hr,6))))); turn[:6]=0
    w=1/(1+3*np.clip(gaussian_filter1d((np.roll(turn,-3)>.35).astype(float),4)*4,0,1)); w=np.where(lock,1e6,w)
    P=N.smooth(T0,w,15.,100.); sh=np.zeros_like(T0); z=np.arange(n); fr=np.clip(np.min(np.abs(z[:,None]-np.where(lock)[0]),axis=1)/15,0,1); g=np.ones(n); hist=[]
    for it in range(260):
        H=N.sweep(P); X,Y,side=N.body(P,H); v,gx,gy=F(X.ravel(),Y.ravel()); v,gx,gy=[a.reshape(X.shape) for a in(v,gx,gy)]; m=np.clip(room-v,0,3); m=m*fr[:,None]; hist.append(int((m>.2).sum())); ii=np.arange(n); pu=np.zeros_like(T0)
        for sd in(1,-1): q=np.where(side==sd,m,0); k=np.argmax(q,axis=1); pu+=np.c_[gx[ii,k],gy[ii,k]]*q[ii,k][:,None]
        pu=np.c_[gaussian_filter1d(pu[:,0],1.5),gaussian_filter1d(pu[:,1],1.5)]; sh=sh*.995+pu*(.9/np.maximum(w,.12))[:,None]*.5; mag=np.hypot(*sh.T); sh*=np.minimum(1,14/np.maximum(mag,1e-6))[:,None]; P=N.smooth(T0+sh,w,15.,100.,g)
        ds=np.hypot(*np.diff(P,axis=0).T); hh=np.unwrap(np.arctan2(*np.diff(P,axis=0).T[::-1])); kk=np.r_[0,np.abs(np.diff(hh))/np.maximum((ds[1:]+ds[:-1])/2,.05),0]; ti=kk>1/N.RMIN
        if ti.any() and it<220: g=np.minimum(g*(1+.12*np.clip(gaussian_filter1d(ti.astype(float),3)*3,0,1)),400)
        if it>30 and max(hist[-8:])==0 and not ti.any(): break
    return P,it
def main():
    ix=rd(G+'net/index.json.gz'); D=rd(G+'drives.json.gz'); done=ix.setdefault('stay',[]); todo=[k for k in STAY if k not in done and (k in sys.argv[1:] or len(sys.argv)<2)]
    if not todo: sys.exit('already done')
    LN={l[0]:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10 for f in glob.glob(G+'net/t_*.gz') for l in rd(f)['lanes']}
    W=World(); N.junctions(W); N.past(W); F=N.Sdf(W)
    for name in todo:
        rt,ids,p0,p1,room,left,la,lb=STAY[name]; c=LineString(join([LN[i] if isinstance(i,int) else [i] for i in ids]))
        if left: c=c.offset_curve(left)
        c=shapely.ops.substring(c,c.project(Point(p0)),c.project(Point(p1)))
        for id in rt:
            d=D[id]; L=LineString(xy(d['line'])); a=L.project(Point(c.coords[0])); b=L.project(Point(c.coords[-1])); assert 5<b-a<400,(name,id,a,b)
            A=max(0,a-60); B=min(L.length,b+60); s1=shapely.ops.substring(L,A,a-GAP); s2=shapely.ops.substring(L,b+GAP,B)
            T0,_=N.resample(np.array([*s1.coords,*c.coords,*s2.coords])); u=np.array([L.project(Point(p)) for p in T0]); lock=np.array([s1.distance(Point(p))<.02 and q<a-GAP-la or s2.distance(Point(p))<.02 and q>b+GAP+lb for p,q in zip(T0,u)])
            P,it=relax(F,T0,lock,room); P=np.r_[[L.interpolate(A).coords[0]],P[1:-1],[L.interpolate(B).coords[0]]]
            o=np.array([L.distance(Point(p)) for p in P]); k=np.where(o>.03)[0]; i,j=max(1,k[0]-1),min(len(P)-2,k[-1]+1); u0,u1=L.project(Point(P[i])),L.project(Point(P[j]))
            m=LineString(P[i:j+1]); new=LineString(list(shapely.ops.substring(L,0,u0).coords)[:-1]+list(m.simplify(.03).coords)+list(shapely.ops.substring(L,u1,L.length).coords)[1:]); dl=new.length-L.length
            def t(x):
                s=x/10
                if s<=u0: return dm(s)
                if s>=u1: return dm(s+dl)
                return dm(u0+(s-u0)*(u1-u0+dl)/(u1-u0))
            d['line']=[dm(v) for p in new.coords for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]
            if d.get('moves'): d['moves']=[[t(x*10)/10,t(y*10)/10,e] for x,y,e in d['moves']]
            for k in('stops','sig','cross'):
                for x in ix['routes'][id][k]: x[0]=t(x[0])
            Q,_=N.resample(np.array(new.coords)); H=N.sweep(Q); X,Y,_=N.body(Q,H); v=F(X.ravel(),Y.ravel())[0].reshape(X.shape).min(1); z=slice(int(u0),int(u1+dl)+1); q=P[i:j+1]; hh=np.unwrap(np.arctan2(*np.diff(q,axis=0).T[::-1])); r=1/max(1e-6,np.abs(np.diff(hh)).max())
            print(f'{name} {id}: s {u0:.0f}-{u1:.0f} longer by {dl:+.2f}, {it+1} rounds, tightest radius {r:.1f}, least room {v[z].min():.2f} at {Q[z][v[z].argmin()].round(1)}')
        if name in SIDE:
            i,e,far=SIDE[name]
            for f in glob.glob(G+'net/t_*.gz'):
                t=rd(f)
                for l in t['lanes']:
                    if l[0]!=i: continue
                    assert not any(len(q)>4 and q[4] for q in l[9] or []); P=np.array(LineString(LN[i]).segmentize(3).coords); u=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; h=N.head(P); k=np.clip(1-(u[-1]-u)/far,0,1); k=k*k*(3-2*k)*e
                    n=np.round((P+np.c_[-np.sin(h),np.cos(h)]*k[:,None])*10).astype(int); v=np.r_[0,np.cumsum(np.hypot(*np.diff(n/10,axis=0).T))]; l[8]=[int(x) for x in np.r_[n[:1],np.diff(n,axis=0)].ravel()]; z=lambda c:dm(float(np.interp(c/10,u,v)))
                    if l[10]: l[10]=[[a,b,z(c)] for a,b,c in l[10]]
                    for q in(11,12):
                        if l[q]: l[q]=[[a,z(c)] for a,c in l[q]]
                    wr(f,t); print('lane',i,'moved at its end',e)
        if name in MOVE:
            i,q=MOVE[name]
            for f in glob.glob(G+'net/t_*.gz'):
                t=rd(f); k=[l for l in t['lanes'] if l[0]==i]
                for l in k: n=[[dm(v) for v in p] for p in q]; l[8]=[*n[0],n[1][0]-n[0][0],n[1][1]-n[0][1]]; print('lane',i,'redrawn')
                if k: wr(f,t)
        done.append(name)
    for id,a,b,e in MOVES: L=LineString(xy(D[id]['line'])); D[id]['moves']=sorted([*(D[id].get('moves') or []),[round(L.project(Point(a)),1),round(L.project(Point(b)),1),e]]); print(id,D[id]['moves'])
    for p in ix['poles']:      # a pole that stands on the very edge of what a bus sweeps
        if math.dist(p[6:8],POLE[:2])<1.5: a=math.atan2(p[7]-POLE[3],p[6]-POLE[2]); p[6],p[7]=round(p[6]+.06*math.cos(a),2),round(p[7]+.06*math.sin(a),2); print('pole',p[1])
    for f in glob.glob(G+'net/t_*.gz'):
        t=rd(f); q=[r for c in t['furn'] for r in c[2] if r[0] in('signal','signalped') and r[4].get('id') in BLACK]
        for r in q: r[4]['black']=1
        if q: wr(f,t); print('black posts',len(q))
    for f in sorted(glob.glob(G+'net/t_*.json.gz')):
        t=json.load(gzip.open(f)); q=0
        for l in t['lanes']:
            for a,b in CUT:
                if l[0]==a and l[9] and any(c[0]==b for c in l[9]): l[9]=[c for c in l[9] if c[0]!=b]; q=1; print('link',a,'->',b,'taken out')
        if q: wr(f,t)
    wr(G+'drives.json.gz',D); wr(G+'net/index.json.gz',ix)
if __name__=='__main__': main()
