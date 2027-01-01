"""net_superstore.py: Lower Richmond Road before Manor Circus (R68-out 2,004-2,214): two lanes where the map has three from Orchard Road on. Takes lanes 4153 and 4156 (the left one) out, leads 5990 and 5991 into 4154 and 4155, the bus line on to the left one of the two that stay, and brings stop line, crossing and signal post to the new kerb (net_superstore_data.py, net_kerbs.py). Late step on the net; a second run does nothing."""
import json,gzip,math,os,sys,numpy as np
from shapely.geometry import LineString,Point
from net_superstore_data import MV
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
D,ix,A,B=rd('drives.json.gz'),rd('net/index.json.gz'),rd('net/t_3_4.json.gz'),rd('net/t_2_4.json.gz')
if not any(l[0]==4156 for l in B['lanes']): sys.exit('already done')
d=D['R68-out']; L=LineString(np.array(d['line'],float).reshape(-1,2)/10); S=np.r_[0,np.cumsum(np.hypot(*np.diff(np.array(L.coords),axis=0).T))]
sm=lambda x:(lambda x:x*x*(3-2*x))(np.clip(x,0,1)); off=lambda s:-MV*sm((s-2004)/54)*(1-sm((s-2190)/24))
def at(s,o):
    p,a,b=[L.interpolate(v) for v in(s,s-3,s+3)]; h=math.atan2(b.y-a.y,b.x-a.x); return np.array([p.x-math.sin(h)*o,p.y+math.cos(h)*o])
K=sorted([s for s in S if s<2003 or s>2215]+list(np.arange(2004,2214.1,3.))); P=np.array([at(s,off(s)) if 2004<s<2214 else np.array(L.interpolate(s).coords[0]) for s in K]); u=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; m=lambda x:int(round(np.interp(x/10,K,u)*10))
d['line']=[int(round(float(v)*10)) for v in P.ravel()]; d['stops']=[m(x) for x in d['stops']]; d['limit']=[[m(x),v] for x,v in d['limit']]
for k in('stops','sig','cross'):
    for x in ix['routes']['R68-out'][k]: x[0]=m(x[0])
enc=lambda P:(lambda z:[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()])(np.round(np.array(P)*10).astype(int))
pts=lambda l:np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10
a={l[0]:l for l in A['lanes']}; b={l[0]:l for l in B['lanes']}; pr=lambda p:L.project(Point(p))
e=pr(pts(a[5990])[-1]); s1=pr(pts(b[4157])[0])
for i,o in((5990,0),(5991,-3.4)): q=pts(a[i]); s0=pr(q[0]); a[i][8]=enc([q[0]]+[at(s,off(s)+o) for s in(s0+12,(s0+e+12)/2,e)])
for i,o,j in((4154,0,4157),(4155,-3.4,4158)): a[i][8]=enc([at(s,off(s)+o) for s in(e+2.,(e+s1)/2,s1-8)])
# the two that stay, on the new line
for i,o in((4157,0),(4158,-3.35)):
    l=b[i]; q=pts(l); g0=LineString(q); ss=[x for x in np.arange(s1,pr(q[-1])-6,9.)]; r=[at(s,off(s)+o) for s in ss if s<2196]+[q[-1]]; g=LineString(np.round(r,1))
    for f,n in((10,2),(11,1)):
        for x in l[f] or []: x[n]=round(g.project(g0.interpolate(x[n]/10))*10)
    l[8]=enc(r)
a[5990][9]=[[4154,0,0,3]]; a[5991][9]=[[4155,0,0,3]]; a[4154][9]=[[785,1,0,3],[4157,0,0,3]]; a[4154][6]=-1; b[4157][6]=-1
q=pts(a[785]); z=pts(a[4154])[-1]; a[785][8]=enc([q[0]+(0,1.5),*q[1:]]); q=pts(a[786]); a[786][8]=enc([*q[:-1],q[-1]+(0,1.5)]); a[786][9]=[[4157,1,1,1]]
A['lanes']=[l for l in A['lanes'] if l[0]!=4153]; B['lanes']=[l for l in B['lanes'] if l[0]!=4156]
# crossing, stop line, post
c=ix['crossings'][196]; g=ix['signals'][59]; s=pr(c[:2]); W=6.9; mid=1.75-W/2
n=at(s,off(s)+mid); c[0],c[1],c[4]=round(float(n[0]),2),round(float(n[1]),2),W
w=g[9][0]; s=pr(w[:2]); n=at(s,off(s)+mid); w[0],w[1],w[4]=round(float(n[0]),2),round(float(n[1]),2),W; g[1],g[2]=c[0],c[1]
post=g[8][0]; s=pr(post[:2]); n=at(s,off(s)+1.75+.55); old=post[:2]; post[0],post[1]=round(float(n[0]),2),round(float(n[1]),2); hit=0
for T in(A,B):
    for cell in T['furn']:
        for r in cell[2]:
            if r[0] in('signal','signalped') and math.dist(r[1:3],old)<.1: r[1],r[2]=post[0],post[1]; hit+=1
assert hit==1,hit
wr('drives.json.gz',D); wr('net/index.json.gz',ix); wr('net/t_3_4.json.gz',A); wr('net/t_2_4.json.gz',B); print('two lanes before Manor Circus; line longer by %.2f m'%(u[-1]-L.length))
