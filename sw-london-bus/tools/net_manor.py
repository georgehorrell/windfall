"""Last step for the net at the crossroads in Teddington: python3 tools/net_manor.py      (after net_kerbs.py; safe to repeat)
Edits the finished net and bus lines from net_manor_data.py: stop lines, crossings, signal posts, the two lanes that ran where pavement is, and what is measured along the routes there. All ids stay; two crossings are added at the end of the list."""
import glob,math,os,sys
import numpy as np
from shapely.geometry import LineString,Point
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import load,save
import net_manor_data as M
R=lambda v:round(float(v)*100)/100
C=(431.,-135.); near=lambda x,y,r=32:math.hypot(x-C[0],y-C[1])<r
def pts(v): return np.array(v,float).reshape(-1,2)/10
def lines():
    """new bus lines; returns for each route old and new distances at the cut, or nothing when done before"""
    D=load('game/data/drives.json.gz'); out={}
    for id,q in M.LINES.items():
        q=np.array(q); P=pts(D[id]['line']); L=LineString(P); ref=LineString(q)
        a,b=(L.project(Point(q[0])),L.project(Point(q[-1])))
        s=np.r_[0,np.cumsum(np.hypot(*np.diff(P,axis=0).T))]; mid=[L.distance(Point(p)) for p in shp(ref)]
        if max(mid)<.12: print(' ',id,'line is in place'); continue
        if L.distance(Point(q[0]))>.3 or L.distance(Point(q[-1]))>.3 or b<a: sys.exit(f'{id}: the line has moved at the cut, make a new piece')
        new=np.r_[P[s<a-.5],q,P[s>b+.5]]; N=LineString(new); u=np.linspace(a,b,60); k=np.maximum.accumulate([N.project(Point(L.interpolate(x))) for x in u]); dl=N.length-L.length
        f=lambda x,u=u,k=k,dl=dl:x if x<u[0] else x+dl if x>u[-1] else float(np.interp(x,u,k)); out[id]=f; g=lambda x:round(f(x/10)*10)
        D[id]['line']=[round(float(c)*10) for p in new for c in p]; D[id]['stops']=[g(x) for x in D[id]['stops']]; D[id]['limit']=[[g(x),v] for x,v in D[id]['limit']]; print(' ',id,'new line from %.0f to %.0f, longer by %.2f m'%(a,b,dl))
    if out: save('game/data/drives.json.gz',D)
    return D,out
def shp(l): return [l.interpolate(x) for x in np.arange(0,l.length,2.)]
def onto(P,bus,start=None):
    """lane points near the crossroads moved on to a bus line, eased in over 25 m"""
    P=np.array(LineString(P).segmentize(4).coords); o=[]
    for p in P:
        g=bus.project(Point(p)); q=np.array(bus.interpolate(g).coords[0]); k=np.clip((58-math.hypot(p[0]-424,p[1]+130))/25,0,1)*(np.hypot(*(q-p))<2.6); o.append(p*(1-k)+q*k)
    if start is not None: a=bus.project(Point(start)); o=[p for p in o if bus.project(Point(p))>a+1]; o=[np.array(bus.interpolate(a).coords[0])]+o      # the lane begins before its stop line
    return np.array(LineString(o).simplify(.05).coords)
def main():
    D,cut=lines(); ix=load('game/data/net/index.json.gz'); X=ix['crossings']; S=ix['signals'][0]; assert S[0].startswith('Ferry Road / Kingston'),S[0]
    ids=[]
    for i,c,h,ln,la in M.CROSS:
        if i is None: i=next((j for j,x in enumerate(X) if math.hypot(x[0]-c[0],x[1]-c[1])<1.5),len(X))
        z=[c[0],c[1],h,3.0,ln,1,0]
        if i==len(X): X.append(z)
        else: X[i]=z
        ids.append((i,c,la))
    S[8]=[[x,y,h,g,int(p)|2*int(f)] for x,y,h,g,f,p,_ in M.HEADS]
    f=[p for p in sorted(glob.glob('game/data/net/t_*.json.gz'))]; T={p:load(p) for p in f}; dirty=set(); LN={l[0]:(p,l) for p,d in T.items() for l in d['lanes']}
    bus={k:LineString(pts(D[k]['line'])) for k in M.LINES}; touched=set(); clr={i for i,_,_ in ids}
    get=lambda l:np.cumsum(pts(l[8]),axis=0)
    st=bus['R68-in'].interpolate(bus['R68-in'].project(Point(M.STOPS[0]['at']))-3); done=st.distance(Point(get(LN[6972][1])[0]))<.2      # lanes moved before: leave them
    for i,b in() if done else((4660,'R68-in'),(6972,'R68-in'),(4661,'R68-out'),(6973,'R68-out')):
        l=LN[i][1]; P0=get(l); P=onto(P0,bus[b],st if i==6972 else None)
        q=[round(float(v)*10) for p in P for v in p]; l[8]=q[:2]+[q[j]-q[j-2] for j in range(2,len(q))]; touched.add(i)
    for i,(p,l) in LN.items():                                    # crossings
        if l[11] and any(a in clr for a,_ in l[11]): l[11]=[x for x in l[11] if x[0] not in clr] or 0; touched.add(i)
    for i,c,la in ids:
        for k in la: l=LN[k][1]; g=LineString(get(l)); s=min(max(g.project(Point(c)),.2),g.length-.2); l[11]=sorted((l[11] or [])+[[i,round(s*10)]],key=lambda x:x[1]); touched.add(k)
    S[9]=[]
    for q in M.STOPS:                                             # stop lines, and who yields where
        l=LN[q['lane']][1]; g=LineString(get(l)); s=min(max(g.project(Point(q['at'])),.5),g.length-.3)
        for k in{q['lane'],q['old']}-{None}:
            m=LN[k][1]; m[10]=[x for x in(m[10] or []) if x[0]!=0] or 0; touched.add(k)
            if k!=q['lane']: m[9]=[[a,t,0,3,*z] for a,t,_,_,*z in m[9]]
        l[10]=[[0,q['g'],round(s*10)]]+(l[10] or [])
        l[9]=[[a,t,2,2,*z] if t==2 else [a,t,3,3,*z] for a,t,_,_,*z in l[9]]; S[9].append([R(q['at'][0]),R(q['at'][1]),q['h'],q['g'],q['w']])
    for i in touched: dirty.add(LN[i][0])
    # along the routes
    for id,r in ix['routes'].items():
        if id in cut:
            for k in('stops','sig','cross'):
                for x in r[k]: x[0]=round(cut[id](x[0]/10)*10)
        if not any(x[1]==0 for x in r['sig']): continue
        L=LineString(pts(D[id]['line'])); hd=lambda s:math.atan2(*[(b-a) for a,b in zip(L.interpolate(s-1).coords[0],L.interpolate(s+1).coords[0])][::-1])
        on=lambda c,w:(lambda s:s if L.distance(Point(c))<w else None)(L.project(Point(c)))
        a=[(on(q['at'],2.6),q) for q in M.STOPS]; a=[(s,q) for s,q in a if s is not None and abs(math.remainder(hd(s)-q['h'],2*math.pi))<.6]
        r['sig']=sorted([x for x in r['sig'] if x[1]!=0]+[[round(s*10),0,q['g']] for s,q in a if q['lane']!=6969 or not any(z['lane']!=6969 for _,z in a)],key=lambda x:x[0])
        r['cross']=sorted([x for x in r['cross'] if x[1] not in clr]+[[round(L.project(Point(c))*10),i] for i,c,_ in ids if L.distance(Point(c))<X[i][4]/2+.3],key=lambda x:x[0])
        print(' ',id,'signal',[x for x in r['sig'] if x[1]==0],'crossings',[x for x in r['cross'] if x[1] in clr])
    save('game/data/net/index.json.gz',ix)
    # posts
    for p,d in T.items():
        for cx,cy,L in d['furn']:
            if (cx,cy)!=(1,-1): continue
            L[:]=[r for r in L if not(r[0] in('signal','signalped','guardrail') and near(r[1],r[2]))]
            L+=[['signal',x,y,h,{'id':0,'group':g,**({'ped':True} if pd else {}),**({'far':True} if fr else {}),**e,'black':1}] for x,y,h,g,fr,pd,e in M.HEADS]
            L+=[['signalped',x,y,h,{'id':0,'group':'p','ph':h,'black':1}] for x,y,h in M.PEDS]; dirty.add(p)
    for p in dirty: save(p,T[p])
    print('lanes changed',sorted(touched),'tiles',sorted(os.path.basename(p) for p in dirty),'crossings',[i for i,_,_ in ids])
if __name__=='__main__': main()
