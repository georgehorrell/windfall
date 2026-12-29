"""Real heights along the bus routes: refits game/data/terrain within reach of every route to the 1 m laser survey, with the road decks the bare-earth model leaves out.
usage: python3 tools/ground_heights.py WORK    WORK/x holds the unpacked tiles of lidar_composite_dtm and lidar_composite_last_return_dsm, 2022, 1 m, TQ1065 1070 1565 1570 1575 2075
(Environment Agency, Open Government Licence v3, https://environment.data.gov.uk/survey). Needs rasterio and pyproj with the OSTN15 grid, as photo_aerial.py does.
Run after ground_terrain.py and before riverside_river_ground.py; then buildings_data.py, which stores the height of every house. The 10 m grid keeps its format.
Each 10 m node is fitted by least squares to the 2 m samples round it, the bus roads counting most, so that the ramps of the railway bridges stand at their real height."""
import gzip,json,os,sys,math,collections
import numpy as np, shapely, scipy.sparse as sp
from scipy.sparse.linalg import cg
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from shapely.geometry import LineString,box
R0=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'); P=lambda *a:os.path.join(R0,*a)
FULL,END,Q=95,150,2                                              # metres from a route: laser alone, old terrain alone; sample spacing
load=lambda f:json.load(gzip.open(P(f))); pts=lambda a:np.array(a,float).reshape(-1,2)/10
def step(p,ds=2.):
    q=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; t=np.linspace(0,q[-1],max(3,int(q[-1]/ds)+1)); x,y=np.interp(t,q,p[:,0]),np.interp(t,q,p[:,1]); return x,y,np.unwrap(np.arctan2(np.gradient(y),np.gradient(x))),t
def main(work):
    from photo_aerial import to_bng,shifts,Tifs
    bng=to_bng(); off=(-.26,.45); D,S=(Tifs(work,k+'-2022-1') for k in('lidar_composite_dtm','lidar_composite_last_return_dsm'))
    def laser(T,x,y): e,n=bng(np.asarray(x)-off[0],np.asarray(y)-off[1]); return T.sample(e,n)
    m=json.load(open(P('game/data/terrain.json'))); f=P('game/data/terrain.i16.gz'); W,H,X0,Y1,st=m['width'],m['height'],m['x0'],m['y1'],m['step']; old=np.frombuffer(gzip.open(f).read(),'<i2').reshape(H,W)*m['scale']
    lines=[LineString(pts(r['line'])) for r in load('data/routes.json.gz')]+[LineString(pts(r['line'])) for r in load('game/data/drives.json.gz').values()]
    dr=shapely.union_all([l.simplify(.2) for l in lines]); shapely.prepare(dr); tree=cKDTree(np.concatenate([np.c_[step(np.array(l.coords))[:2]] for l in lines]))
    # ---- decks: along each road bridge, the last returns under cars and leaves
    rd=load('data/roads.json.gz'); T=rd['tags']; deck=[]
    for l in rd['links']:
        t=T[l[3]]
        if not t.get('bridge') or t.get('highway') in('footway','cycleway','path','steps','track'): continue
        p=pts(l[4]); g=LineString(p); d=shapely.distance(dr,shapely.points(p)); near=dr.distance(g)
        if near>END or near<9 or t.get('highway')=='service': continue             # out of reach, above or under the buses (the buses' own bridges are found below), or a car park ramp
        L=g.length; u=(p[-1]-p[-2])/np.hypot(*(p[-1]-p[-2])); v=(p[0]-p[1])/np.hypot(*(p[0]-p[1])); x,y,h,t0=step(np.r_[[p[0]+v*24],p,[p[-1]+u*24]],1.); o=np.arange(-3.,3.1,1.)
        a=laser(S,x[:,None]-np.sin(h)[:,None]*o,y[:,None]+np.cos(h)[:,None]*o); b=laser(D,x[:,None]-np.sin(h)[:,None]*o,y[:,None]+np.cos(h)[:,None]*o); z=np.sort(a,1)[:,1:4].mean(1); gr=np.median(b,1)
        z=np.minimum(z,nd.median_filter(z,25)+.25); z=nd.gaussian_filter1d(z,2.5); gap=nd.binary_dilation(z-gr>.45,iterations=4)
        if gap.any(): deck.append((np.c_[x,y][gap],z[gap],5.5)); print('deck %-22s %4.0f m, up to %.1f m above the ground model, top %.1f'%(t.get('name'),L,(z-gr).max(),z[gap].max()))
    # the buses' own road: where the last returns leave the ground model without a jump there is a deck
    road=[]; seen=[]; dk=[]
    for l in lines:
        x,y,h,t0=step(np.array(l.coords),1.); o=np.arange(-3.,3.1,1.); X,Y=x[:,None]-np.sin(h)[:,None]*o,y[:,None]+np.cos(h)[:,None]*o; a,b=(np.concatenate([laser(T1,X[i:i+200],Y[i:i+200]) for i in range(0,len(x),200)]) for T1 in(S,D))
        gr=np.nanmedian(b,1); z=np.sort(a,1)[:,1:4].mean(1); lab,n=nd.label(nd.binary_closing(z-gr>.45,iterations=2)); g=gr.copy()
        for i,sl in enumerate(nd.find_objects(lab)):
            i0,i1=max(0,sl[0].start-5),min(len(x),sl[0].stop+5); q=z[i0:i1]
            if i1-i0<17 or (z-gr)[sl].max()<1.2 or abs(np.diff(q)).max()>.42: continue
            q=nd.gaussian_filter1d(q,2.); g[i0:i1]=q; dk.append(np.c_[x[i0:i1],y[i0:i1],q,h[i0:i1]]); xy=np.c_[x,y][i0:i1]
            deck.append((xy,q,13. if xy[:,0].min()>1380 and xy[:,0].max()<1600 and xy[:,1].max()<-2000 else 10.)); c=tuple((xy[len(xy)//2]/60).round())
            if c not in seen: seen.append(c); print('deck on a route %4d m at (%.0f, %.0f), %.1f m above the ground model, top %.1f'%(i1-i0-10,*xy[len(xy)//2],(z-gr)[sl].max(),q.max()))
        road.append((x,y,h,g))
    dk=np.concatenate(dk); dt=cKDTree(dk[:,:2]); o=[]
    for x,y,h,g in road:                                         # a lane whose own returns were muddled by traffic takes the deck of the lane beside it
        e,k=dt.query(np.c_[x,y]); on=(e<11)&(abs(np.sin(h-dk[k,3]))<.35)&(dk[k,2]>g+.2); o.append(np.c_[x,y,nd.gaussian_filter1d(np.where(on,dk[k,2],g),2.)])
    road=np.concatenate(o); road=road[np.isfinite(road[:,2])]; rtree=cKDTree(road[:,:2])
    # ---- samples, a 250 m cell at a time
    keys=set()
    for x,y in tree.data: 
        for dx in(-END,END):
            for dy in(-END,END): keys.add((int((x+dx)//250),int((y+dy)//250)))
    roads=[LineString(pts(l[4])) for l in rd['links'] if T[l[3]].get('highway') not in('footway','cycleway','path','steps','track')]; rt=shapely.STRtree(roads)
    SX,SY,SZ,SW=[],[],[],[]; n=250//Q; cc=(np.arange(n+16)-8+.5)*Q
    for cx,cy in sorted(keys):
        gx,gy=np.meshgrid(cx*250+cc,cy*250+cc); d=tree.query(np.c_[gx.ravel(),gy.ravel()],distance_upper_bound=END+20)[0].reshape(gx.shape)
        if d.min()>END: continue
        z=laser(D,gx,gy)
        if np.isnan(z).all(): continue
        z=np.where(np.isfinite(z),z,np.nan)
        for q,h,w in deck:
            if q[:,0].max()+w<gx.min() or q[:,0].min()-w>gx.max() or q[:,1].max()+w<gy.min() or q[:,1].min()-w>gy.max(): continue
            e,k=cKDTree(q).query(np.c_[gx.ravel(),gy.ravel()]); end=(k==0)|(k==len(q)-1); e=np.where(end&(e>1.),99.,e).reshape(gx.shape); z=np.where(e<w,h[k].reshape(gx.shape),z)      # not past the ends of the deck
        pt=shapely.points(gx,gy); r=np.full(gx.shape,99.); 
        i,j=rt.query(pt.ravel(),predicate='dwithin',distance=7.); r.reshape(-1)[i]=6.
        k=np.isfinite(z); w=np.where(d<9,8.,np.where(d<13,2.5,np.where(r<7,1.5,.5)))
        e,k1=rtree.query(np.c_[gx.ravel(),gy.ravel()],distance_upper_bound=27); k1[k1>=len(road)]=0; off1=abs(z.ravel()-road[k1,2]).reshape(gx.shape); e=e.reshape(gx.shape)
        zr=road[k1,2].reshape(gx.shape); c=np.clip(.2+(e-6)*.05,.2,.6); z=np.where(e<14,zr+np.clip(z-zr,-c,c),z)      # the 10 m grid cannot carry a bank right beside the road: it starts 14 m out,
        w=np.where((e<14)&(off1>.3),np.maximum(w,3.),np.where((e>=14)&(e<26)&(off1>.6),.05,w))                         # and must not pull the road with it
        s=slice(8,-8); ok=(k&(d<END+12))[s,s]; g=nd.gaussian_filter(np.where(k,z,0),1.)/np.maximum(nd.gaussian_filter(k.astype(float),1.),1e-6); z=np.where(d<11,g,z)
        SX.append(gx[s,s][ok]); SY.append(gy[s,s][ok]); SZ.append(z[s,s][ok]); SW.append(w[s,s][ok])
    x,y,z,w=map(np.concatenate,(SX,SY,SZ,SW)); print(len(x),'samples')
    # ---- least squares for the nodes in reach
    u,v=(x-X0)/st,(Y1-y)/st; k=(u>=0)&(v>=0)&(u<W-1)&(v<H-1); u,v,z,w=u[k],v[k],z[k],w[k]; i,j=u.astype(int),v.astype(int); a,b=u-i,v-j
    c=np.concatenate([j*W+i,j*W+i+1,(j+1)*W+i,(j+1)*W+i+1]); used,ci=np.unique(c,return_inverse=True); r=np.tile(np.arange(len(u)),4); val=np.concatenate([(1-a)*(1-b),a*(1-b),(1-a)*b,a*b])*np.tile(w,4)
    A=sp.csr_matrix((val,(r,ci)),(len(u),len(used))); idx=np.full(W*H,-1); idx[used]=np.arange(len(used)); reg=[]
    for d1 in(1,W):                                              # a little stiffness, so that nodes with few samples behave
        t=np.where((idx[np.clip(used-d1,0,W*H-1)]>=0)&(idx[np.clip(used+d1,0,W*H-1)]>=0))[0]; n=len(t); reg.append(sp.csr_matrix((np.r_[np.ones(n),-2*np.ones(n),np.ones(n)],(np.tile(np.arange(n),3),np.r_[idx[used[t]-d1],t,idx[used[t]+d1]])),(n,len(used))))
    M=(A.T@A+1.5**2*sum(q.T@q for q in reg)+1e-3*sp.eye(len(used))).tocsr(); base=old.ravel()[used]; q=A.T@(z*w)+1e-3*base
    s,info=cg(M,q,x0=base,rtol=1e-8,maxiter=4000,M=sp.diags(1/M.diagonal())); print('cg',info)
    nx,ny=X0+st*(used%W),Y1-st*(used//W); d=tree.query(np.c_[nx,ny])[0]; t=np.clip((END-d)/(END-FULL),0,1); t=t*t*(3-2*t)
    new=old.copy().ravel(); new[used]=base*(1-t)+s*t; new=new.reshape(H,W); Z=np.round(new/m['scale'])
    far=tree.query(np.c_[(X0+st*np.arange(W)[None]+np.zeros((H,1))).ravel(),(Y1-st*np.arange(H)[:,None]+np.zeros((1,W))).ravel()],distance_upper_bound=END+30)[0].reshape(H,W)
    near=(far>FULL)&(far<=END+30); Z[near]=np.round(Z[near]/3)*3
    ch=abs(new-old); print('nodes %d, changed over 0.3 m %d, over 1 m %d, most %.2f'%(len(used),(ch>.3).sum(),(ch>1).sum(),ch.max()))
    with gzip.GzipFile(f,'wb',9,mtime=0) as g: g.write(Z.astype('<i2').tobytes())
    print('terrain.i16.gz %d kB'%(os.path.getsize(f)//1024))
if __name__=='__main__': main(sys.argv[1])
