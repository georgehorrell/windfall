"""python3 tools/net_atpole.py : where the front door stops, 1.3 m short of the pole, for every stop of every route (drives.json.gz and net/index.json.gz). The pole itself stays. Runs after net_width.py, which changes the length of the bus lines; may be run again."""
import json,gzip,os,numpy as np
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../game/data/'); SHORT=1.3
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    with open(G+f,'wb') as h: h.write(gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0))
D,X=rd('drives.json.gz'),rd('net/index.json.gz')
# bus lines moved left where they came out of a bend too close to the oncoming lane: a point of the line as baked, metres to move, metres before the point where it begins and is whole, metres after where it ends to be whole and is gone
from scipy.ndimage import gaussian_filter1d
LEFT=[((1671.4,3258.1),.9,(17,5),(4,20)),((1288.9,2766.9),.75,(24,5),(6,22))]          # Hill Street, Richmond, below the bend from George Street: 4.9 m to the kerb on the left, a car waiting on the right; Richmond Road at Cambridge Park: the bus swung out into the oncoming lane although there are 5 m to the kerb inside the bend
def ease(t): t=np.clip(t,0,1); return t*t*(3-2*t)
for (x,y),m,(b0,b1),(a0,a1) in LEFT:
    for id,d in D.items():
        P=np.array(d['line'],float).reshape(-1,2)/10; c=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; u=np.arange(0,c[-1],.5); Q=np.c_[np.interp(u,c,P[:,0]),np.interp(u,c,P[:,1])]; r=np.hypot(Q[:,0]-x,Q[:,1]-y); k=int(r.argmin())
        if r[k]>.35 or Q[min(k+8,len(Q)-1),1]>Q[k,1]: continue          # another line, or moved already
        w=ease((u-u[k]+b0)/(b0-b1))*(1-ease((u-u[k]-a0)/(a1-a0)))*m; t=np.gradient(Q,axis=0); t/=np.hypot(*t.T)[:,None]; Q=Q+np.c_[-t[:,1],t[:,0]]*w[:,None]; b=w[:,None]/m if x<1500 else 0*w[:,None]; Q=Q*(1-b)+b*np.c_[gaussian_filter1d(Q[:,0],8),gaussian_filter1d(Q[:,1],8)]; q=(u>u[k]-b0)&(u<u[k]+a1)
        N=np.r_[P[c<=u[k]-b0],Q[q][::2],P[c>=u[k]+a1]]; d['line']=[round(float(v)*10) for v in N.ravel()]; dl=np.hypot(*np.diff(N,axis=0).T).sum()-c[-1]; r_=X['routes'][id]; f=lambda z:round(z+dl*10) if z/10>u[k] else z; d['limit']=[[f(z),v] for z,v in d['limit']]
        for q_ in('sig','cross'):
            for z in r_[q_]: z[0]=f(z[0])
        print('moved left',id,round(u[k]),'length %+.2f'%(np.hypot(*np.diff(N,axis=0).T).sum()-c[-1]))
pole={p[0]:p for p in X['poles']}; n=0
for id,r in X['routes'].items():
    st=r['stops'] if isinstance(r,dict) else r; P=np.array(D[id]['line'],float).reshape(-1,2)/10; g=np.diff(P,axis=0); L=np.hypot(*g.T); c=np.r_[0,np.cumsum(L)]; last=0
    for i,q in enumerate(st):
        p=np.array(pole[q[1]][3:5],float); t=np.clip(((p-P[:-1])*g).sum(1)/np.maximum(L**2,1e-9),0,1); d=np.hypot(*(P[:-1]+g*t[:,None]-p).T); d[np.abs(c[:-1]+t*L-q[0]/10)>40]=99; j=int(d.argmin())
        if d[j]>5: print('left as it is:',id,i,pole[q[1]][1],'pole %.1f m off the line'%d[j]); last=q[0]; continue
        s=min(max(round((c[j]+t[j]*L[j]-SHORT)*10),last+10,0),round(c[-1]*10)); s=s if s>=0 else 0
        if abs(s-q[0])>30: print('moved',id,i,pole[q[1]][1],round((s-q[0])/10,1),'m')
        q[0]=D[id]['stops'][i]=last=s; n+=1
wr('drives.json.gz',D); wr('net/index.json.gz',X); print(n,'stops')
# flags set further back from the kerb, where the mirror of a bus coming round a bend would pass within half a metre
for q in X['poles']:
    if q[0]=='12898_27240' and np.hypot(q[6]-q[3],q[7]-q[4])<.9: k=1.12/np.hypot(q[6]-q[3],q[7]-q[4]); q[6],q[7]=round(q[3]+(q[6]-q[3])*k,2),round(q[4]+(q[7]-q[4])*k,2); wr('net/index.json.gz',X); print('flag set back',q[1])          # Cambridge Park, B
# a guessed lamp post on the very edge of the kerb inside the bend at Cambridge Park
t=rd('net/t_1_2.json.gz'); m=[o for c in t['furn'] for o in c[2] if o[0]=='lamp' and abs(o[1]-1289.45)<.3 and abs(o[2]-2759.2)<.3]
for o in m: o[1],o[2]=1290.55,2758.4
if m: wr('net/t_1_2.json.gz',t); print('lamp set back')
# baked guesses that photographs rule out
GONE=[('t_0_-1','wheelie',342.6,-239.38)]        # Ferry Road, Teddington: no bin in front of the cream house
for f,kind,x,y in GONE:
    t=rd('net/%s.json.gz'%f); k=0
    for c in t['furn']:
        a=len(c[2]); c[2]=[o for o in c[2] if not(o[0]==kind and abs(o[1]-x)<.3 and abs(o[2]-y)<.3)]; k+=a-len(c[2])
    if k: wr('net/%s.json.gz'%f,t)
    print('taken away:',kind,k)
