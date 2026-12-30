"""python3 tools/net_beside.py [route ids] : traffic lanes that run beside a bus's swept path with less than 0.4 m to spare for a car 1.85 m wide, and what is left with the bus 0.3 m off its line to either side.
Own lane, lanes the bus changes into or crosses, and roads that cross at an angle are left out (crossed ones are listed apart)."""
import sys,os,json,subprocess,tempfile,math
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import *
from net_drives import swept,head
CAR=.925; NEED=.4
def beside(Q,H,P,near=9.):
    """for lane points P: nearest index of the drive, signed side (+ left), whether parallel"""
    d=np.hypot(P[:,None,0]-Q[None,:,0],P[:,None,1]-Q[None,:,1]); i=d.argmin(1); g=np.gradient(P,axis=0) if len(P)>1 else np.ones((1,2)); hp=np.arctan2(g[:,1],g[:,0]); hq=head(Q)[i]
    lat=-np.sin(hq)*(P[:,0]-Q[i,0])+np.cos(hq)*(P[:,1]-Q[i,1]); return i,lat,np.abs(np.sin(hp-hq))<.35,np.cos(hp-hq)>0,d.min(1)<near
def kind(lat,same,m):
    a=lat[m]
    if same[m].mean()>.5 and np.median(np.abs(a))<1.15: return 'own'
    if a.min()<-.5 and a.max()>.5 or np.abs(a).min()<.9 and same[m].mean()>.5: return 'crossed'
    return 'beside'
def spare(P,u):
    """room between a car on each point and the bus's sweep; negative and growing the deeper the point lies inside it"""
    q=shapely.points(P); return np.where(shapely.contains_xy(u,P[:,0],P[:,1]),-shapely.distance(q,u.boundary),shapely.distance(q,u))-CAR
def nearest(j,lat,same,m,others):
    """is this the lane the bus is in: no other lane its way lies closer to its line"""
    return same[m].mean()>.5 and np.median(np.abs(lat[m]))<1.9 and not any(o<np.median(np.abs(lat[m]))-.05 for o in others)
def main(ids):
    D=load('game/data/drives.json.gz'); f=tempfile.mktemp('.json'); subprocess.run(['node',os.path.join(ROOT,'tools/net_lanes.mjs'),f],check=True); L=json.load(open(f)); os.remove(f)
    G=[np.array(l[3],float).reshape(-1,2) for l in L]; T=shapely.STRtree([LineString(g) for g in G]); tot=0; dump={}
    for id in ids or D:
        S,Q,H=swept(D[id]['line']); U=[shapely.union_all(S[a:a+60]) for a in range(0,len(S),50)]; seen={}
        for a,u in enumerate(U):
            for j in T.query(u.buffer(CAR+NEED)):
                if u.distance(shapely.LineString(G[j]))<CAR+NEED: seen.setdefault(int(j),[]).append(a)
        for j,A in sorted(seen.items(),key=lambda q:q[1][0]):
            a0,a1=max(0,A[0]*50-10),min(len(Q),A[-1]*50+80); u=shapely.union_all(S[a0:a1]); P=G[j]; i,lat,par,same,near=beside(Q[a0:a1],H[a0:a1],P); m=par&near
            if m.sum()<2: continue
            c=spare(P,u); z=m&(c<NEED); k=kind(lat,same,m)
            if k=='beside' and same[m].mean()>.5 and L[j][1]=='road':
                x,y=P[m].mean(0); q0=int(np.median(i[m])); ot=[]
                for j2 in T.query(shapely.Point(x,y).buffer(7)):
                    if j2!=j and L[j2][1]=='road':
                        g2=T.geometries[j2]; w=g2.project(shapely.Point(x,y)); r=g2.interpolate(w); r1=g2.interpolate(min(g2.length,w+.5)); r0=g2.interpolate(max(0,w-.5))
                        if 0<w<g2.length and math.cos(math.atan2(r1.y-r0.y,r1.x-r0.x)-H[a0+q0])>.7: ot.append(np.hypot(Q[a0:a1][:,0]-r.x,Q[a0:a1][:,1]-r.y).min())
                if nearest(j,lat,same,m,ot): k='own'
            if not z.any() or k=='own': continue
            q=int(np.argmin(np.where(z,c,9))); tot+=k=='beside'; [dump.setdefault(str(L[j][0]),[]).append([id,int(z0),int(z1)]) for z0,z1 in [(np.where(z)[0][0],np.where(z)[0][-1])]]
            print(f"{id:8s} {k:8s} {L[j][1]:5s} lane {L[j][0]} {'with' if same[m].mean()>.5 else 'against'}, {'left' if lat[q]>0 else 'right'}: s {a0+i[z].min():.0f}-{a0+i[z].max():.0f}, spare {c[q]:.2f} m ({c[q]-.3:.2f} with the bus 0.3 m over) at ({P[q][0]:.1f},{P[q][1]:.1f}), lane metre {q} of {L[j][2]:.0f}")
    print(tot,'lanes too close beside a route')
    if not ids: print('tight.json.gz',save('game/data/net/tight.json.gz',dump),'bytes: lane id -> [route, first metre, last metre] where a car and the bus of that route do not both fit')
if __name__=='__main__': main(sys.argv[1:])
