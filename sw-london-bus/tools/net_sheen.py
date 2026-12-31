"""net_sheen.py: Upper Richmond Road West before Clifford Avenue (33-in 4,742-4,828): two lanes up to the stop line, the left one straight on (the 33), the right one for the South Circular (air photo 2008: two queues side by side from 4,757).
Moves the 33-in line into the left lane, ends lane 7023 at 4,745 and adds lanes 8210 (left) and 8211 (right). Run once, after net_width_step.py; a second run does nothing."""
import json,gzip,os,sys,numpy as np
from shapely.geometry import LineString,Point
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
A,B,C,E=4742,4761,4806,4828; LEFT,RIGHT=.9,-2.0
D,ix,t=rd('drives.json.gz'),rd('net/index.json.gz'),rd('net/t_3_3.json.gz')
if any(l[0]==8210 for l in t['lanes']): sys.exit('already done')
L=LineString(np.array(D['33-in']['line'],float).reshape(-1,2)/10); dm=lambda v:int(round(v*10))
def at(s,o):
    p,q=[L.interpolate(s+k).coords[0] for k in(-1,1)]; c=L.interpolate(s); h=np.hypot(q[0]-p[0],q[1]-p[1]); return (c.x-(q[1]-p[1])/h*o,c.y+(q[0]-p[0])/h*o)
sm=lambda x:x*x*(3-2*x)
off=lambda s:LEFT*(sm(np.clip((s-A)/(B-A),0,1))-sm(np.clip((s-C)/(E-C),0,1)))
# the bus
S=[L.project(Point(p)) for p in L.coords]; K=[s for s in S if s<A-1 or s>E+1]+list(np.arange(A,E+.1,2.)); K=sorted(set(K)); P=[at(s,off(s)) if A<=s<=E else L.interpolate(s).coords[0] for s in K]
u=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(P),axis=0).T))]; m=lambda x:dm(np.interp(x/10,K,u)); d=D['33-in']
d['line']=[dm(v) for p in P for v in p]; d['stops']=[m(x) for x in d['stops']]; d['limit']=[[m(x),v] for x,v in d['limit']]; r=ix['routes']['33-in']
for k in('stops','sig','cross'):
    for x in r[k]: x[0]=m(x[0])
print('33-in longer by %.2f m'%(u[-1]-L.length))
# the lanes
l=next(l for l in t['lanes'] if l[0]==7023); Q=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10; g=LineString(Q); stop=g.interpolate(l[10][0][2]/10); cr=g.interpolate(l[11][0][1]/10); end=L.project(Point(Q[-1]))
def enc(P): z=np.round(np.array(P)*10).astype(int); return [int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]
q=[p for p in Q if L.project(Point(p))<A]+[at(A+1.,0)]; l[8]=enc(q); l[9]=[[8210,0,3,3],[8211,0,3,3]]; l[10]=0; l[11]=0; i=t['lanes'].index(l)
for n,o,nx in((8210,LEFT,[[7028,0,3,3]]),(8211,RIGHT,[[3227,2,2,2]])):
    q=[at(s,o) for s in np.r_[np.arange(B-3,end,5.),end]]; h=LineString(np.round(np.array(q),1)); i+=1
    t['lanes'].insert(i,l[:6]+[8211 if n==8210 else -1,-1]+[enc(q),nx,[[48,0,dm(h.project(stop))]],[[88,dm(h.project(cr))]],0]); t['lanes'][i][6:8]=[-1,8211] if n==8210 else [8210,-1]; t['lanes'][i][0]=n
# one stop line across both lanes
z=ix['signals'][48]; assert z[0]=='Clifford Avenue'; w=next(w for w in z[9] if w[3]==0 and abs(w[2]-3.06)<.02); s=L.project(Point(w[:2])); x,y=at(s,-.45); w[0],w[1],w[4]=round(x,2),round(y,2),6.4
wr('drives.json.gz',D); wr('net/index.json.gz',ix); wr('net/t_3_3.json.gz',t); print('done, stop line at %.1f, lanes end %.1f'%(s,end))
