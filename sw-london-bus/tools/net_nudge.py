"""python3 tools/net_nudge.py     after net_bake.py (safe to repeat): traffic lanes moved where the lane rule put a lorry over the kerb or a car beside the line the bus takes.
data/net_moves.json: [lane id, start and end as baked (metres), new points (metres)], and [from, to, points] for turns that need more than the curve game/world/net.js draws between two lane ends.
Signals, crossings and stops on a moved lane keep their place on the ground. A move whose lane is no longer where it was is reported and left out."""
import glob,os
from net_common import *
def main():
    J=json.load(open(os.path.join(ROOT,'data/net_moves.json'))); mv={m[0]:m for m in J['lanes']}; tn={(t[0],t[1]):t[2] for t in J['turns']}; F=sorted(glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz'))); T={f:json.load(gzip.open(f)) for f in F}; ends={}; done=set(); miss=[]
    line=lambda q:np.cumsum(np.array(q,float).reshape(-1,2),axis=0)/10
    for f,t in T.items():
        for l in t['lanes']:
            P=line(l[8]); m=mv.get(l[0])
            if m:
                a,e=m[1][:2],m[1][2:]; n=np.array(m[2],float).round(1)
                if math.dist(P[0],a)<.3 and math.dist(P[-1],e)<.3:
                    A,B=LineString(P),LineString(n); put=lambda s:dm(min(B.length,max(0,B.project(A.interpolate(s/10)))) if A.project(A.interpolate(s/10))<A.length-.05 else B.length)
                    for k in(10,11,12):
                        if l[k]: l[k]=[[*q[:-1],put(q[-1])] for q in l[k]]
                    q=[dm(v) for c in n for v in c]; l[8]=q[:2]+[q[i]-q[i-2] for i in range(2,len(q))]; P=n; done.add(f)
                elif not(math.dist(P[0],n[0])<.06 and math.dist(P[-1],n[-1])<.06): miss.append(l[0])
            ends[l[0]]=(P[0],P[-1])
    for f,t in T.items():
        for l in t['lanes']:
            for q in l[9]:
                p=tn.get((l[0],q[0]))
                if not p: continue
                a,b=ends[l[0]][1],ends[q[0]][0]
                if math.dist(a,p[0])>.3 or math.dist(b,p[-1])>.3: miss.append((l[0],q[0])); continue
                c=[int(round(v*100)) for w in [a,*p[1:-1],b] for v in w]; c=c[:2]+[c[i]-c[i-2] for i in range(2,len(c))]
                if q[4:]!=[c]: q[4:]=[c]; done.add(f)
    for f in done: save(os.path.relpath(f,ROOT),T[f])
    print('lanes moved',len(mv),'turns drawn',len(tn),'files',len(done),'not where they were:',miss)
if __name__=='__main__': main()
