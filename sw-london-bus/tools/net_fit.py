"""Streets where the mapped carriageway (centreline widened by its lane count) reaches into the houses: moved and narrowed to lie between the walls that stand there, with a pavement on either side.
usage: python3 tools/net_fit.py [names]      measures wall to wall in game/data/buildings and writes data/net_fit.json, which World in net_common.py applies for drives, lanes, ground and furniture alike.
Run again after a buildings bake that moves walls beside these streets; then net_drives.py and the rest of the net order."""
import os,sys,glob,json,math
import numpy as np, shapely
from shapely.geometry import LineString,Point,Polygon
from scipy.ndimage import gaussian_filter1d,minimum_filter1d
from net_common import World,load,xy,ROOT,width
# name, links in order along the street, lanes, carriageway width, pavement wished for on each side
# width of the road where a zone begins and ends, if not that of the map there
ENDS={'Sheen Road':(7.8,None),'Sheen Road, Kings Road to Manor Road':(7.8,10.0)}
ZONES=[('Sheen Road, Kings Road to Manor Road',[420505,420504,393974,393973,393972,393971,393970,393969,420503,420502],2,7.8,1.9),      # one lane each way, 7 to 9 m between the kerbs on the air photo of 2008, not four lanes
 ('Sheen Road',[420506,420507,420508,420509,420510,420511,420512],2,7.0,1.9),
 ('Hill Street',[482509,220844],2,6.8,1.9),
 ('Petersham Road, the narrows',[484538],2,5.5,.45),
 ('Petersham Road, Dysart',[210820],2,5.8,.9),
 ('Ham Street',[304652,400204,163718],2,6.4,1.4),
 ('Whitton Road',[208203,282871,282872,282873],2,6.2,1.4),
 ('Stanley Road',[265625],2,6.6,1.7),
 ('Church Street, Hampton',[427034,223576],0,0,1.4)]
def walls():
    """ground outlines of every building of the game, bridges overhead left out"""
    P=[]
    for f in glob.glob(os.path.join(ROOT,'game/data/buildings/*_*.json.gz')):
        X,Y=[int(v)*250 for v in os.path.basename(f).split('.')[0].split('_')]
        for i,b in enumerate(load(f)['b']):
            if b[9]&16 and b[6]>=44: continue
            R=[[r[k:k+2] for k in range(0,len(r)-1,3)] for r in b[11]]
            if b[9]&64: R.append([w[:2] for w in (b[18] if len(b)>18 and b[18] else b[10])])
            P+=[Polygon([(X+x/10,Y+y/10) for x,y in q]).buffer(0) for q in R if len(q)>2]
    return [p for p in P if p.area>1]
def chain(W,ids):
    """one line through the links, first link's far end first"""
    L=[xy(W.links[i][4]) for i in ids]
    if len(L)>1 and min(np.hypot(*(L[0][0]-e)) for e in(L[1][0],L[1][-1]))<.3: L[0]=L[0][::-1]
    o=[L[0]]
    for a in L[1:]:
        if np.hypot(*(a[-1]-o[-1][-1]))<np.hypot(*(a[0]-o[-1][-1])): a=a[::-1]
        assert np.hypot(*(a[0]-o[-1][-1]))<.3,ids; o.append(a[1:])
    return np.concatenate(o)
def main():
    W=World(fit=False); P=walls(); T=shapely.STRtree(P); out=[]; f=os.path.join(ROOT,'data/net_fit.json'); only=sys.argv[1:]; was={z['name']:z for z in json.load(open(f))} if only else {}      # names given: only those are measured, the rest stays as it is
    for name,ids,lanes,wid,pave in ZONES:
        if only and name not in only: out.append(was[name]); continue
        C=LineString(chain(W,ids)); n=int(C.length); s=np.linspace(0,C.length,n+1); p=np.array([C.interpolate(u).coords[0] for u in s]); g=gaussian_filter1d(p,2.5,axis=0,mode='nearest'); g[0],g[-1]=p[0],p[-1]
        t=np.gradient(g,axis=0); t/=np.hypot(*t.T)[:,None]; N=np.c_[-t[:,1],t[:,0]]
        def ray(sd):
            o=np.full(n+1,14.)
            for i in range(n+1):
                l=LineString([p[i],p[i]+sd*N[i]*14])
                for k in T.query(l,'intersects'): o[i]=min(o[i],shapely.distance(Point(p[i]),P[k].intersection(l)))
            return minimum_filter1d(o,5)
        L,R=ray(1),ray(-1); old=np.interp(s,np.cumsum([0]+[LineString(xy(W.links[i][4])).length for i in ids])[:-1],[width(W.tag(i)) for i in ids]); w=np.full(n+1,float(wid)) if wid else old.copy(); e=np.clip(np.minimum(s,s[-1]-s)/14,0,1); e=e*e*(3-2*e); b=old.copy(); a_=ENDS.get(name,(None,None)); b[:n//2]=a_[0] or b[:n//2]; b[n//2:]=a_[1] or b[n//2:]; w=b*(1-e)+w*e
        lo,hi=-(R-w/2-pave),L-w/2-pave; m=(lo+hi)/2; bad=lo>hi; lo,hi=np.where(bad,m,lo),np.where(bad,m,hi); z=np.clip(0,lo,hi)
        for _ in range(300): z=np.clip(gaussian_filter1d(z,3),lo,hi)*e
        z=gaussian_filter1d(z,2)*e; q=p+N*z[:,None]
        print(f'{name}: shift {z.min():.2f}..{z.max():.2f} left+; wall to wall at the narrowest {(L+R).min():.1f} m; pavement left {(L-z-w/2)[8:-8].min():.2f} right {(R+z-w/2)[8:-8].min():.2f}; width {w.min():.1f}')
        out.append(dict(name=name,links=ids,lanes=lanes,width=wid,line=[[round(float(a),2),round(float(b),2)] for a,b in q],old=[[round(float(a),2),round(float(b),2)] for a,b in p],w=[round(float(v),2) for v in w],w0=[round(float(v),2) for v in old]))
    json.dump(out,open(os.path.join(ROOT,'data/net_fit.json'),'w'),separators=(',',':'))
if __name__=='__main__': main()
