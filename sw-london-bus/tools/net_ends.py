"""python3 tools/net_ends.py     last step for the lanes (safe to repeat): gives every lane that ends without a way on one that exists on the ground.
1 a lane beside others that do go on takes their movement, one lane over (or merges where there is no second lane)   2 the closed end of a two-way street: round into the lane coming back
3 LISTED: roads read off the map one by one   4 SHUT: ends only buses may enter; no car is sent in.   What is left ends at the edge of the map data, far from any bus. tools/net_test.mjs checks the result."""
import glob,os
from net_common import *
# from: [to, turn 0 straight 1 left 2 right 3 round, yield 1 give way, priority, points between in metres]
LISTED={6691:[[576,2,0,3,[(1872.7,1665.9),(1868.8,1670.0),(1868.6,1676.4)]]],      # loop off Petersham Road: ways 5192-5193-5150 of the map lead back to it
        6692:[[1447,1,1,1,None],[6614,2,1,0,None]]}                                    # The Crescent comes out on Claremont Road
SHUT={653}                                                                             # bus loop at Manor Road (access=no in the map)
def main():
    nm=lambda i:T[at[i][0]]['names'][at[i][1][1]]; F=sorted(glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz'))); T={f:load(os.path.relpath(f,ROOT)) for f in F}; at={l[0]:(f,l) for f,t in T.items() for l in t['lanes']}; done=set(); n=collections.Counter()
    P={i:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10 for i,(f,l) in at.items()}; hd=lambda p:math.atan2(*(p[1]-p[0])[::-1]); he=lambda p:math.atan2(*(p[-1]-p[-2])[::-1])
    go=lambda l:[q for q in l[9] if q[0] in at]
    def put(i,q,why): f,l=at[i]; l[9]=[*go(l),q]; done.add(f); n[why]+=1; print('  %-8s %d > %d  %s'%(why,i,q[0],T[at[i][0]]['names'][l[1]] or '-'))
    for i in SHUT:
        for f,l in at.values():
            if any(q[0]==i for q in l[9]): l[9]=[q for q in l[9] if q[0]!=i]; done.add(f); n['shut']+=1; print('  shut     %d > %d'%(l[0],i))
    left=[]
    for i,(f,l) in sorted(at.items()):
        if go(l) or i in SHUT: continue
        if i in LISTED:
            for to,t,y,p,pts in LISTED[i]:
                q=[to,t,y,p]
                if pts: c=[int(round(v*100)) for w in [P[i][-1],*pts,P[to][0]] for v in w]; q.append(c[:2]+[c[k]-c[k-2] for k in range(2,len(c))])
                put(i,q,'listed')
            continue
        best=None
        for side,back in((7,6),(6,7)):                                       # neighbours to the right, then to the left; the way back over the target's lanes is the opposite one
            j,k=l[side],1
            while j in at and not go(at[j][1]): j=at[j][1][side]; k+=1
            if j in at and (best is None or k<best[1]): best=(j,k,back)
        if best:
            j,k,back=best; q=min(go(at[j][1]),key=lambda q:q[1])[:4]; to=q[0]
            for _ in range(k):
                m=at[to][1][back]
                if m in at: to=m
            put(i,[to,*q[1:]],'beside'); continue
        if not l[5]&1:
            c=[(math.dist(P[i][-1],P[j][0]),j) for j,(_,m) in at.items() if j!=i and nm(j)==nm(i) and not m[5]&1 and math.dist(P[i][-1],P[j][0])<9 and math.cos(hd(P[j])-he(P[i]))<-.8]
            if c: put(i,[min(c)[1],3,1,0],'round'); continue
        left.append(i)
    for f in done: save(os.path.relpath(f,ROOT),T[f])
    print(dict(n),'still ending',[(i,T[at[i][0]]['names'][at[i][1][1]] or '-',*P[i][-1].round().astype(int).tolist()) for i in left])
if __name__=='__main__': main()
