"""net_uxbridge.py: High Street, Hampton Hill, southbound before Uxbridge Road (R68-out 11,735-11,785, 285-in): two lanes up to the stop line, the left one straight on, the right one for Uxbridge Road (Commons 152723664: two lanes with arrows, broken line between them; the road is 9.9 m wide here).
Moves the two bus lines to 1.7 m from the kerb, lane 4543 with them, and widens the stop line. The R68-out keeps to the left lane, the 285-in takes the right one and turns from there. Lane 8220 is the right lane for traffic, from 20 m before the stop line. It is closed (index.json "closed": lane, routes) when the player drives the 285-out, which swings through its front end when it turns in from Uxbridge Road; lane 4543 keeps its own right turn for that case. Late step on the net, after net_stopback.py; a second run does nothing."""
import json,gzip,math,os,sys,numpy as np
from shapely.geometry import LineString,Point
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
K0,K1=np.array([-1969.65,-882.]),np.array([-1974.,-908.])      # the east kerb
f_=(K1-K0)/np.hypot(*(K1-K0)); l_=np.array([-f_[1],f_[0]])      # along the way south, and to its left (towards the kerb)
NEAR,RIGHT,BUS,NEW=1.7,5.0,4.7,8220
pos=lambda u,k:K0+f_*u-l_*k      # u metres on, k metres from the kerb
sm=lambda x:x*x*(3-2*x)
D,ix=rd('drives.json.gz'),rd('net/index.json.gz'); F='net/t_-2_-1.json.gz'; t=rd(F)
w=next(w for w in ix['signals'][16][9] if math.dist(w[:2],(-1975.18,-905.61))<2.5)
if w[4]==5.9: sys.exit('already done')
def pull(L):
    """the line with a point every 2 m where it is moved: full from u=2 to 24, eased over 16 m before and 18 m after"""
    U=lambda s:(np.array(L.interpolate(s).coords[0])-K0)@f_; s0,s1=[L.project(Point(pos(u,2.3))) for u in(-16,44)]
    S=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(L.coords),axis=0).T))]; K=sorted(set([s for s in S if s<s0-.5 or s>s1+.5]+list(np.arange(s0,s1,2.)))); P=[]
    for s in K:
        p=np.array(L.interpolate(s).coords[0]); u=U(s)
        if s0<=s<=s1: w=sm(np.clip((u+16)/18,0,1))*(1-sm(np.clip((u-24)/18,0,1))); k=-(p-K0)@l_; p=p+l_*(k-NEAR)*w if w>0 else p
        P.append(p)
    return K,np.array(P)
for r in('R68-out','285-in'):
    d=D[r]; L=LineString(np.array(d['line'],float).reshape(-1,2)/10); K,P=pull(L); u=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; m=lambda x:int(round(np.interp(x/10,K,u)*10))
    if r=='285-in':
        # over into the right lane by u=3, the same turn 3 m further on, and into the old line where that runs along Uxbridge Road
        mv=BUS-NEAR; U=(P-K0)@f_; k=-(P-K0)@l_; a=next(i for i in range(len(P)) if U[i]>-24 and -24<U[i]<30 and abs(k[i])<9); e=next(i for i in range(a,len(P)) if k[i]>9); Q=P.copy()
        for i in range(a,e): Q[i]=P[i]-l_*mv*sm(np.clip((U[i]+24)/27,0,1))
        z=next(i for i in range(e,len(P)) if k[i]>-(Q[e-1]-K0)@l_+1.5); P=np.r_[Q[:e],P[z:]]; K=list(K[:e])+list(K[z:]); u=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]
    d['line']=[int(round(float(v)*10)) for v in P.ravel()]; d['stops']=[m(x) for x in d['stops']]; d['limit']=[[m(x),v] for x,v in d['limit']]
    for k in('stops','sig','cross'):
        for x in ix['routes'][r][k]: x[0]=m(x[0])
    print(r,'longer by %.2f m, moved up to %.2f'%(u[-1]-L.length,max(L.distance(Point(p)) for p in P)))
enc=lambda P:(lambda z:[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()])(np.round(np.array(P)*10).astype(int))
lane=lambda i:next(l for l in t['lanes'] if l[0]==i)
a=lane(4543); Q=LineString(np.cumsum(np.array(a[8],float).reshape(-1,2),axis=0)/10); st,cr=[Q.interpolate(s/10) for s in(a[10][0][2],a[11][0][1])]; us,uc=[(np.array(q.coords[0])-K0)@f_ for q in(st,cr)]
p0=np.array(Q.coords[0]); ue=(np.array(Q.coords[-1])-K0)@f_; q=[p0]+[pos(v,NEAR+.1) for v in(2.,8.,14.,20.,26.,ue)]; g=LineString(np.round(q,1)); a[8]=enc(q); a[10][0][2]=round(g.project(Point(pos(us,NEAR+.1)))*10); a[11][0][1]=round(g.project(Point(pos(uc,NEAR+.1)))*10)
# the right lane, up to the stop line: a car waiting for a gap stays out of the way of those turning left out of Uxbridge Road
right=[x for x in a[9] if x[0]==4547]; q=[pos(v,RIGHT) for v in np.linspace(us-20,us+1,6)]; g=LineString(np.round(q,1)); b=a[:6]+[4543,-1]+[enc(q),right,[[16,0,round(g.project(Point(pos(us,RIGHT)))*10)]],0,0]; b[0]=NEW; a[6:8]=[-1,NEW]; t['lanes'].insert(t['lanes'].index(a)+1,b)
p=lane(4112); p[9]=[[4543,0,3,3],[NEW,0,3,3]]; ix['closed']=[[NEW,['285-out']]]
c=pos((np.array(w[:2])-K0)@f_,3.25); w[0],w[1],w[4]=round(float(c[0]),2),round(float(c[1]),2),5.9
wr('drives.json.gz',D); wr('net/index.json.gz',ix); wr(F,t); print('4543',a[9:],'line',w)
