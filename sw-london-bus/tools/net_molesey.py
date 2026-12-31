"""Roads south of the Thames at Hampton Court, which the source extract (Greater London only) does not have.
python3 tools/net_molesey.py links      makes data/net_extra.json.gz from the OpenStreetMap survey: the roads split at their junctions, the grass islands, and the R68 on the station's bus road
net_common.World reads that file. The lanes are laid into the finished net by net_molesey_lanes.py."""
import sys,os,json,gzip,math,collections
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import load,save
KEEP=('highway','name','ref','lanes','lanes:forward','lanes:backward','oneway','maxspeed','bridge','layer','service','access','width','surface','turn:lanes','turn:lanes:forward','turn:lanes:backward','bus')
PRIVATE={'w803808749','w803808750','w848046581','w848046583','w911727792','w848046585'}             # courts of flats, not seen from the road
HAVE={'w4864117','w30630049','w744371209','w156191236','w290489952','w491094530','w744371210'}      # north of the bridge end: in the net already
SET={                                                             # what the photographs show and the map leaves open (Mapillary dash camera, 2 July 2026)
 'w185515842':{'width':'4.6','maxspeed':'20 mph','name':'Station Approach'},'w624282099':{'width':'5.2','maxspeed':'20 mph','name':'Station Approach'},'w868333447':{'width':'6.0','maxspeed':'20 mph','name':'Station Approach'},'w868333448':{'width':'12.5','maxspeed':'20 mph','name':'Station Approach'},'w869955724':{'width':'4.6','maxspeed':'20 mph','name':'Station Approach','oneway':'-1'},
 'w52128637':{'lanes':'2','width':'6.4'},'w1097129133':{'lanes':'2','width':'6.4'},'w1097129140':{'lanes':'2','width':'6.4'},'w1097129131':{'lanes':'2','width':'6.4'},'w1097129134':{'lanes':'2','width':'6.4'},'w1097129132':{'lanes':'2','width':'6.4'},
 'w185518203':{'width':'6.0','name':'Station Approach'},'w3345044':{'width':'6.0','name':'Station Approach'},'w165395873':{'width':'6.4'},'w165395868':{'width':'6.0'},'w165395872':{'width':'6.0'},'w1097129531':{'width':'6.0'},'w166507043':{'width':'5.6'}}
GRASS=('w272745969','w272745970','w272745971','w272745972','w272745973','w272745974','w272745975','w272745976','w272745977')
def links():
    from shapely.geometry import LineString,box
    o=load('data/survey/osm_r68.json.gz'); R=load('data/roads.json.gz'); W=[]; far=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../data/survey/molesey_roads.json')))['roads']      # the same map, not cut off 150 m from the route
    far={'w%d'%w['way']:w for w in far if w['tags'].get('highway')!='service' and 'Sadlers' not in w['tags'].get('name','') and w['tags'].get('access')!='private'}; own={w['id'] for w in o['roads']}
    for i,w in far.items():
        z=LineString([w['pts'][j:j+2] for j in range(0,len(w['pts']),2)]).intersection(box(-12200,-34200,-7800,-28000)); z=max(getattr(z,'geoms',[z]),key=lambda g:g.length)
        if z.length<60 or z.geom_type!='LineString' or i in HAVE|PRIVATE: continue
        t={k:v for k,v in w['tags'].items() if k in KEEP}; t.update(SET.get(i,{})); W.append((i,[(round(a),round(b)) for a,b in z.coords],t))
    for w in o['roads']:
        for c in w['line']:
            if not(-10450<c[0]<-7800 and -32300<c[1]<-29050) or w['id'] in PRIVATE|HAVE|{z[0] for z in W}: continue
            t={('highway' if k=='class' else k):v for k,v in w.items() if ('highway' if k=='class' else k) in KEEP and v is not None}; t.update(SET.get(w['id'],{})); W.append((w['id'],[tuple(c[i:i+2]) for i in range(0,len(c),2)],t))
    use=collections.Counter(p for _,P,_ in W for p in set(P)); ends={p for _,P,_ in W for p in(P[0],P[-1])}; node={(-8640,-29906):1746}; nn=lambda p:node.setdefault(p,9100000+len(node)); L=[]; tags=[]; ids={}
    for w,P,t in W:
        tags.append(t); a=0
        for i in range(1,len(P)):
            if i==len(P)-1 or use[P[i]]>1 or P[i] in ends:
                q=P[a:i+1]; id_=9200000+len(L); L.append([id_,nn(q[0]),nn(q[-1]),len(tags)-1,[int(v) for p in q for v in p]]); ids.setdefault(w,[]).append(id_); a=i
    sur={l[0]:l for l in L+R['links']}; way=lambda *a:[(i if d>0 else -i) for w,d in a for i in ids[w][::d]]
    bridge=[(-144991),(-40696)]
    pin=way(('w185515842',1),('w624282099',1),('w868333447',1),('w868333448',1),('w1097129132',1),('w1097129140',1),('w1097129131',1),('w1097129141',-1),('w37700266',-1),('w6846777',-1),('w1388285074',-1))+[-40696,-144991]
    pout=[144991,40696]+way(('w1388285074',1),('w869955724',-1),('w185515842',1),('w624282099',1),('w868333447',1))
    def chain(K):
        s=0; o=[]; pts=[]
        for i in K:
            a=sur[abs(i)][4]; a=[(a[j],a[j+1]) for j in range(0,len(a),2)][::1 if i>0 else -1]; o.append([round(s),i]); s+=sum(math.dist(p,q) for p,q in zip(a,a[1:]))
            if pts and math.dist(pts[-1],a[0])>2: sys.exit(('gap',i,pts[-1],a[0]))
            pts+=a[1:] if pts else a
        return o,pts,s
    ins,pi,_=chain(pin); outs,po,_=chain(pout); print('in',ins,'\nout',outs)
    ar={a['id']:a['poly'] for a in o['areas']}; isl=[[int(v) for q in ar[g][0] for v in(q if isinstance(q,list) else [q])] for g in GRASS]
    save('data/net_extra.json.gz',dict(drop=[9000001,9000002],tags=tags,links=L,grass=isl,start=dict(links=ins,line=[v for p in pi for v in p]),end=dict(links=outs,line=[v for p in po for v in p])))
    print(len(L),'links',len(tags),'roads',len(node),'nodes',len(isl),'islands')
# the turn from the bus road round to the lights, driven by hand: down the bus road, round the apron (one 12 m wide mouth in the frames), into the left lane
TURN=[(-861.3, -3005.0), (-863.2, -3014.6), (-865.9, -3024.6), (-867.0, -3032.5), (-867.5, -3040.5), (-867.9, -3048.0), (-868.2, -3055.0), (-868.3, -3061.4), (-868.52, -3063.53), (-869.19, -3065.57), (-870.26, -3067.42), (-871.69, -3069.02), (-873.42, -3070.28), (-875.38, -3071.15), (-877.48, -3071.59), (-879.62, -3071.59), (-881.72, -3071.15), (-883.67, -3070.28), (-885.41, -3069.02), (-886.84, -3067.42), (-887.91, -3065.57), (-888.58, -3063.53), (-888.8, -3061.4), (-888.6, -3055.0), (-887.6, -3048.0), (-885.6, -3040.6), (-882.9, -3033.0), (-880.6, -3024.6)]
def lines(old,raw):
    """joins the new start and end to the finished bus lines (old), using the path net_drives.py found for the new roads (raw); every distance along R68-in after the bridge stays what it was"""
    import numpy as np
    from shapely.geometry import LineString,Point
    from scipy.interpolate import splprep,splev
    A,B=[json.load(gzip.open(f)) for f in(old,raw)]; P=lambda d:np.array(d['line'],float).reshape(-1,2)/10
    def y_at(L,y): g=L.intersection(LineString([(-900,y),(-780,y)])); return min((L.project(q) for q in getattr(g,'geoms',[g])),key=lambda u:-L.interpolate(u).x if False else abs(L.interpolate(u).x+ (850 if y<-2900 else 815)))
    def cum(p): return np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]
    a,b=P(A['R68-in']),P(B['R68-in']); La,Lb=LineString(a),LineString(b); ca,cb=cum(a),cum(b)
    sb0=max(u for u in np.arange(0,250,.5) if Lb.interpolate(u).y<-3014.); sb1=y_at(Lb,-2950); sa=y_at(La,-2950)
    t=np.array(TURN); tck,_=splprep(np.r_[t,[np.array(Lb.interpolate(sb0+k).coords[0]) for k in(0,4,8,12)]].T,s=.25,k=3); c=np.array(splev(np.linspace(0,1,60),tck)).T
    j=Lb.project(Point(c[-1])); n=np.r_[c,b[(cb>j+1)&(cb<sb1-1)],a[ca>sa]]; N=LineString(n); cut=N.project(La.interpolate(sa))-sa; print('start cut by %.2f m'%cut)
    if cut<0: sys.exit('the new start is shorter than the old one')
    f=np.array([N.interpolate(u).coords[0] for u in np.r_[cut]]); q=np.r_[f,n[cum(n)>cut+.5]]; A['R68-in']['line']=[round(float(v)*10) for v in q.ravel()]; print('R68-in',round(La.length,2),'->',round(LineString(q).length,2))
    a,b=P(A['R68-out']),P(B['R68-out']); La,Lb=LineString(a),LineString(b); ca,cb=cum(a),cum(b)
    for u in np.arange(La.length-60,La.length-900,-1):
        z=La.interpolate(u)
        if Lb.distance(z)<.05 and Lb.distance(La.interpolate(u-6))<.05: break
    k=Lb.project(z); q=np.r_[a[ca<u-.5],[z.coords[0]],b[cb>k+.5]]; A['R68-out']['line']=[round(float(v)*10) for v in q.ravel()]; print('R68-out joined at s',u,'x,y',z.x.__round__(1),z.y.__round__(1),round(La.length,2),'->',round(LineString(q).length,2))
    save('game/data/drives.json.gz',A)
    for id in('R68-in','R68-out'):
        L=LineString(P(A[id])); w=np.arange(0,320,1.) if id=='R68-in' else np.arange(L.length-320,L.length-3,1.); X=np.array([L.interpolate(v).coords[0] for v in w]); h=np.unwrap(np.arctan2(*np.diff(X,axis=0).T[::-1])); r=1/np.maximum(1e-3,abs(h[3:]-h[:-3])/3); print(id,'tightest radius %.1f at s %.0f'%(r.min(),w[r.argmin()+2]))
if __name__=='__main__':
    if sys.argv[1]=='links': links()
    if sys.argv[1]=='lines': lines(*sys.argv[2:4])
