"""python3 tools/net_cross.py     after net_rings.py and net_manor.py: puts signalled crossings, stop lines and priorities where net_cross_data.py says they really are.
Works on the finished net (tiles and index); bus lines stay. Ids of lanes and turns stay, slots of signals and crossings are reused, new ones go to the end. Start it on a net that has not had it yet."""
import glob,os
from scipy.spatial import cKDTree
from net_common import *
import net_drives as ND, net_rings as NR
import net_cross_data as M
r2=lambda v:round(float(v),2); wrap=lambda a:math.remainder(a,2*math.pi)
line=lambda l:LineString(np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10)
def head(g,s): a,b=g.interpolate(max(0,s-1.5)),g.interpolate(min(g.length,s+1.5)); return math.atan2(b.y-a.y,b.x-a.x)
def narrow(D,ln,T,ix,dirty):
    """a road made narrower: lanes, bus lines, poles and what stands along the kerb move in"""
    out={}
    for z in M.NARROW:
        fit=next(q for q in json.load(open(os.path.join(ROOT,'data/net_fit.json'))) if q['name']==z['fit']); z['line']=[tuple(q) for q in fit['line'][::4]]; lo=z.get('before',[]); A0=[*lo,*z['line'],*z.get('after',[])]; cw=np.array(fit['w'])/2
        C=LineString(z['line']); (h0,h1),(l0,l1)=z['half'],z['lane']; dr=z['drop']; keep=set(dr.values()); xm=(z['line'][0][0]-2,z['line'][-1][0]+2)
        def side(p): s=C.project(Point(p)); q=C.interpolate(s); h=head(C,s); return s,(p[0]-q.x)*-math.sin(h)+(p[1]-q.y)*math.cos(h),h
        half=lambda s:float(np.interp(s,np.linspace(0,C.length,len(cw)),cw))
        def inwards(p,d): s,o,h=side(p); k=-math.copysign(d,o); return [p[0]-math.sin(h)*k,p[1]+math.cos(h)*k]
        put=lambda l,P:l.__setitem__(8,(lambda q:q[:2]+[q[j]-q[j-2] for j in range(2,len(q))])([dm(v) for p in P for v in p]))
        for a,b in dr.items():                                              # what went on from the lane that goes
            la,lb=ln[a][1],ln[b][1]; have={q[0] for q in lb[9]}|set(dr); lb[9]+=[q for q in la[9] if q[0] not in have]
            for k in(10,11,12):
                if la[k] and k==12: lb[k]=(lb[k] or [])+la[k]
        for i,(f,l) in ln.items():
            n=l[9] or []; got={q[0] for q in n}
            if any(q[0] in dr for q in n):
                o=[]
                for q in n:
                    if q[0] not in dr: o.append(q)
                    elif dr[q[0]] not in got and all(w[0]!=dr[q[0]] for w in o): o.append([dr[q[0]],*q[1:4]])
                l[9]=o; dirty.add(f)
        for b in keep:
            f,l=ln[b]; l[7]=l[6]=-1; l[4]=39; P=np.cumsum(np.array(l[8],float).reshape(-1,2),axis=0)/10; put(l,[inwards(p,l0-l1) for p in P]); dirty.add(f)
        for a in dr: f,l=ln.pop(a); T[f]['lanes'].remove(l); dirty.add(f)
        for id,d in D.items():
            P=xy(d['line']); CX=LineString(A0); u0=LineString(lo+[z['line'][0]]).length if lo else 0; u1=u0+C.length
            def wide(p): s=CX.project(Point(p)); q=CX.interpolate(s); h=head(CX,s); return s,(p[0]-q.x)*-math.sin(h)+(p[1]-q.y)*math.cos(h),h
            S0=[wide(p) for p in P]; E=z.get('ease',(20,20)); on=[k for k,(s,o,h) in enumerate(S0) if u0-E[0]<s<u1+E[1] and abs(o)<8 and LineString(A0).distance(Point(P[k]))<8]
            if len(on)<5: continue
            L=LineString(P); a,b=on[0],on[-1]; sa,sb=L.project(Point(P[a])),L.project(Point(P[b])); u=np.arange(sa,sb,2.5); N=[]
            for x in u:
                q=np.array(L.interpolate(x).coords[0]); s,o,h=wide(q); f=min(1,max(0,(s-u0+E[0])/E[0] if s<u0 else (u1+E[1]-s)/E[1] if s>u1 else 1)); f=f*f*(3-2*f); dlt=max(0,abs(o)-l1)*f; sg=math.copysign(dlt,o); N.append([q[0]+math.sin(h)*sg,q[1]-math.cos(h)*sg])
            N=np.array(N); new=np.vstack([P[:a],N,P[b:]]); M_=LineString(new); k=np.maximum.accumulate([M_.project(Point(q)) for q in N]); dl=M_.length-L.length
            g=lambda x,u=u,k=k,dl=dl:x if x<u[0] else x+dl if x>u[-1] else float(np.interp(x,u,k)); out[id]=g; t=lambda x:round(g(x/10)*10)
            d['line']=[dm(v) for p in new for v in p]; d['stops']=[t(x) for x in d['stops']]; d['limit']=[[t(x),v] for x,v in d['limit']]; r=ix['routes'][id]
            for w in('stops','sig','cross'):
                for x in r[w]: x[0]=t(x[0])
            print('narrow: line of',id,'from %.0f to %.0f, longer by %.2f m'%(sa,sb,dl))
        n=[0,0]
        for p in ix['poles']:
            s,o,_=side(p[3:5])
            if 0<s<C.length and h0-1<abs(o)<h0+5:
                for k in(3,6,8): p[k:k+2]=map(r2,inwards(p[k:k+2],h0-half(s)))
                n[0]+=1
        for f,t in T.items():
            for cx,cy,L in t['furn']:
                for a in L:
                    if not(xm[0]<a[1]<xm[1]): continue
                    s,o,_=side(a[1:3])
                    if 0<s<C.length and h0-.5<abs(o)<h0+1.9 and a[0] not in('wheelie','nameplate'): a[1:3]=map(r2,inwards(a[1:3],h0-half(s))); n[1]+=1; dirty.add(f)
        print('narrow: poles',n[0],'things',n[1],'lanes gone',len(dr))
    if out: save('game/data/drives.json.gz',D)
    return out
def main():
    W=World(); ND.junctions(W); F=NR.F=ND.Sdf(W); W.buildings(); D=load('game/data/drives.json.gz'); BUS={k:LineString(xy(D[k]['line'])) for k in D}
    fs=sorted(glob.glob(os.path.join(ROOT,'game/data/net/t_*.json.gz'))); T={f:json.load(gzip.open(f)) for f in fs}; ix=load('game/data/net/index.json.gz'); X,S=ix['crossings'],ix['signals']; dirty=set()
    ln={l[0]:(f,l) for f,t in T.items() for l in t['lanes']}; ids=list(ln); G=[line(ln[i][1]) for i in ids]; LT=STRtree(G); g_=dict(zip(ids,G)); posts=[]; lands=[]; keep=[]; gonebel=set(); touched=set(); tx=set()
    if any(s[0]=='Castelnau / Trinity Church Road' for s in S): raise SystemExit('this net has it already')
    v=lambda x,y:float(F(np.array([x]),np.array([y]))[0][0]); road=lambda i:ln[i][1][2]>=1
    cut=narrow(D,ln,T,ix,dirty)
    if cut:
        fs=sorted(T); ids=[i for i in ln]; G=[line(ln[i][1]) for i in ids]; LT=STRtree(G); g_.clear(); g_.update(zip(ids,G)); BUS.update({k:LineString(xy(D[k]['line'])) for k in D})
    at=np.array([z['at'] for z in[*M.PELICANS,*M.ZEBRAS,*M.MOVES,*M.JUNCTIONS]]+[a[2] for z in M.CIRCUS for a in z['arms']]+[a[1] for z in M.CIRCUS for a in z['out']]); B=[]      # outline of every bus body on its way through these places
    for r in D.values():
        Q,_=ND.resample(xy(r['line'])); X_,Y_,_=ND.body(Q,ND.sweep(Q)); P=np.c_[X_.ravel(),Y_.ravel()]; B.append(P[(np.abs(P[:,None]-at[None]).max(2)<50).any(1)] if len(P)<2e5 else np.vstack([P[(np.abs(P-a).max(1)<50)] for a in at]))
    B=cKDTree(np.vstack(B))
    def unlink(sig=(),cross=()):
        for i,(f,l) in ln.items():
            if l[10] and any(a[0] in sig for a in l[10]): l[10]=[a for a in l[10] if a[0] not in sig] or 0; dirty.add(f)
            if l[11] and any(a[0] in cross for a in l[11]): l[11]=[a for a in l[11] if a[0] not in cross] or 0; dirty.add(f)
    def across(at,r=16):
        """the road at a point: middle between its kerbs, direction, width, the lanes that run through"""
        p=np.array(at,float); near=[(g_[ids[k]].distance(Point(p)),ids[k]) for k in LT.query(Point(p).buffer(r))]; near.sort(key=lambda q:(q[0]-(4 if ln[q[1]][1][5]&2 else 0))); i=near[0][1]; g=g_[i]; h=head(g,g.project(Point(p))); L=np.array([-math.sin(h),math.cos(h)])
        if v(*p)<.4: p=np.array(g.interpolate(g.project(Point(p))).coords[0])
        a,b=NR.rays(p,L,22),NR.rays(p,-L,22); p=p+L*(a-b)/2; w=a+b; cut=LineString([p-L*(w/2+.2),p+L*(w/2+.2)]); on=[]
        for k in LT.query(cut.buffer(.1)):
            i=ids[k]; g=g_[i]
            if not g.intersects(cut): continue
            s=g.project(g.intersection(cut).centroid); hh=head(g,s)
            if abs(math.sin(hh-h))<.5: on.append((i,s,1 if math.cos(hh-h)>0 else -1))
        return p,h,w,on
    def out(x,y,to):
        for _ in range(8): q,gx,gy=F(np.array([x]),np.array([y])); e=float(q[0])-to; x-=float(gx[0])*e; y-=float(gy[0])*e
        return x,y
    def post(kind,p,h,o,to=-.6):
        q=[out(p[0],p[1],t) for t in(to,-.85,-1.1)]; d=[B.query(a)[0] for a in q]; x,y=q[0] if d[0]>1.1 else q[int(np.argmax(np.minimum(d,1.2)))]; posts.append([kind,r2(x),r2(y),r2(wrap(h)),o]); return x,y
    def cross(i,p,h,w,on,sig):
        z=[r2(p[0]),r2(p[1]),r2(wrap(h)),3.0 if sig>=0 else 3.4,round(w,1),int(sig>=0),sig]; X.append(z) if i==len(X) else X.__setitem__(i,z); tx.add(i)
        for k,s,_ in on: f,l=ln[k]; s=min(max(s,.2),g_[k].length-.2); l[11]=sorted((l[11] or [])+[[i,dm(s)]],key=lambda q:q[1]); dirty.add(f)
    def stop(k,sig,g,s):
        f,l=ln[k]; s=min(max(s,.5),g_[k].length-.1); l[10]=sorted((l[10] or [])+[[sig,g,dm(s)]],key=lambda q:q[2]); dirty.add(f); q=g_[k].interpolate(s); return np.array([q.x,q.y]),head(g_[k],s)
    def approach(sig,g,L,ped,far=None,left=None):
        """one stop line over the lanes L [(id,s)], with the near post left, one right if the road is wide or one-way, and a far one"""
        Q=[stop(k,sig,g,s) for k,s in L]; h=Q[0][1]; fw=np.array([math.cos(h),math.sin(h)]); lf=np.array([-fw[1],fw[0]]); a=[(q-Q[0][0])@lf for q,_ in Q]; hw=ln[L[0][0]][1][4]/20; hi,lo=max(a)+hw,min(a)-hw; b=min((q-Q[0][0])@fw for q,_ in Q); m=Q[0][0]+fw*b+lf*(hi+lo)/2
        S[sig][9].append([r2(m[0]),r2(m[1]),r2(wrap(h)),g,round(hi-lo,1)]); e=m+fw*1.; l,r=NR.rays(e,lf,9),NR.rays(e,-lf,9); bk=wrap(h+math.pi); touched.add(sig)
        def one(p,flag):
            x,y=post('signal',p,bk,{'id':sig,'group':g,**({'ped':True} if flag&1 else {}),**({'far':True} if flag&2 else {})}); S[sig][8].append([r2(x),r2(y),r2(bk),g,flag])
        one(e+lf*(l+.6) if left is None else np.array(left),1 if ped else 0)
        if len(L)>1 and r<5: one(e-lf*(r+.6),0)                              # a kerb or island on the right
        if far is not None: one(far(fw,lf),2)
        return m,h
    free=[z['drop'] for z in M.ZEBRAS if 'drop' in z]; old={z['sig'] for z in[*M.PELICANS,*M.CIRCUS] if 'sig' in z}|set(free); oldx={z['cross'] for z in[*M.PELICANS,*M.ZEBRAS] if 'cross' in z}; gonebel={i for i in oldx if not X[i][5]}; unlink(old,oldx)
    for z in M.PELICANS:
        p,h,w,on=across(z['at']); i=z.get('cross',len(X)); sig=z['sig'] if 'sig' in z else free.pop() if free else len(S); s=[z['name'],r2(p[0]),r2(p[1]),'crossing',1,1,[30],int(abs(p[0]*7+p[1]*3))%80,[],[]]; S.append(s) if sig==len(S) else S.__setitem__(sig,s)
        cross(i,p,h,w,on,sig); lf0=np.array([-math.sin(h),math.cos(h)]); f0=np.array([math.cos(h),math.sin(h)]); print(z['name'],(round(p[0]),round(p[1])),'crossing',i,'signal',sig,'road %.1f m'%w,'lanes',[(k,round(s,1),round(g_[k].length),d) for k,s,d in on],'off the mapped point %.1f'%math.hypot(p[0]-z['at'][0],p[1]-z['at'][1])); keep.append((p,h,w))
        for d in(1,-1):
            L=[(k,s-z.get('back',4.)) for k,s,e in on if e==d]
            if not L: continue
            short=[k for k,s in L if s<.5]; 
            if short: print('   !! stop line before the start of lane',short)
            approach(sig,0,L,True,lambda fw,lf:p+fw*2.4-lf*(w/2+.6))
    for z in M.ZEBRAS:
        p,h,w,on=across(z['at']); z['cross']=z.get('cross',len(X)); cross(z['cross'],p,h,w,on,-1); lf=np.array([-math.sin(h),math.cos(h)]); keep.append((p,h,w)); print('zebra',z['cross'],(round(p[0]),round(p[1])),'road %.1f m'%w,on)
        for sd in(1,-1): post('belisha',p+lf*sd*(w/2+.55),h-sd*math.pi/2,{'id':z['cross']},-.55)
    for z in M.MOVES:
        g=next(a[1] for k in ids for a in(ln[k][1][10] or []) if a[0]==z['sig'] and g_[k].interpolate(a[2]/10).distance(Point(z['at']))<45 and abs(math.sin(head(g_[k],a[2]/10)-head(g_[z['off'][0]],1)))<.35); unlink((),(z['cross'],))
        for k in ids:                                                       # the old stop lines of this arm
            f,l=ln[k]; q=[a for a in(l[10] or []) if a[0]==z['sig'] and a[1]==g and math.cos(head(g_[k],a[2]/10)-head(g_[z['off'][0]],1))>.8 and g_[k].interpolate(a[2]/10).distance(Point(z['at']))<45]
            if q: l[10]=[a for a in l[10] if a not in q] or 0; l[9]=[[a,t,*((0,3) if y in(2,3) else (y,r)),*o] for a,t,y,r,*o in l[9]]; dirty.add(f); print('   signal',z['sig'],'group',g,'leaves lane',k)
        c0=X[z['cross']]; h0=head(g_[z['off'][0]],1); s=S[z['sig']]; bad=[a for a in s[9] if a[3]==g and math.cos(a[2]-h0)>.8 and math.hypot(a[0]-z['at'][0],a[1]-z['at'][1])<45]; s[9]=[a for a in s[9] if a not in bad]; hd=[a for a in s[8] if a[3]==g and abs(wrap(a[2]-h0-math.pi))<.5]; s[8]=[a for a in s[8] if a not in hd]; drop={(a[0],a[1]) for a in hd}
        for f,t in T.items():
            for cx,cy,L in t['furn']:
                n=len(L); L[:]=[a for a in L if not(a[0]=='signal' and a[-1].get('id')==z['sig'] and (a[1],a[2]) in drop or a[0]=='signalped' and a[-1].get('id')==z['sig'] and math.hypot(a[1]-c0[0],a[2]-c0[1])<c0[4]/2+4 or a[0]=='guardrail' and math.hypot(a[1]-z['at'][0],a[2]-z['at'][1])<c0[4]/2+7)]
                if n!=len(L): dirty.add(f)
        p,h,w,on=across(z['at']); cross(z['cross'],p,h,w,on,z['sig']); keep.append((p,h,w)); print('moved crossing',z['cross'],(round(p[0]),round(p[1])),'road %.1f m'%w,[(k,round(s,1)) for k,s,_ in on]); at={k:s for k,s,_ in on}
        m,h1=approach(z['sig'],g,[(k,at[k]-b) for k,b in z['stop'].items()],True,lambda fw,lf:p+fw*2.4-lf*(w/2+.6))
        for k in z['off']: l=ln[k][1]; l[9]=[[a,t,*((2,2) if t==2 else (3,3)),*q] for a,t,_,_,*q in l[9]]
        W_=[(p,h,w)]
        for c in z.get('also',()):                                          # the other carriageway, beyond the island
            q,h2,w2,on=across(c); i=len(X); cross(i,q,h2,w2,on,z['sig']); keep.append((q,h2,w2)); W_.append((q,h2,w2)); print('   and',i,(round(q[0]),round(q[1])),'road %.1f m'%w2,[(k,round(s,1)) for k,s,_ in on])
        for p,h,w,sd in[(*a,sd) for a in W_ for sd in(1,-1)]:
            lf=np.array([-math.sin(h),math.cos(h)]); q=p+lf*sd*(w/2+.6)
            if not any(math.hypot(q[0]-a[1],q[1]-a[2])<3.4 for a in posts): post('signalped',q,h-sd*math.pi/2,{'id':z['sig'],'group':'p','ph':r2(wrap(h-sd*math.pi/2))})
    for z in M.JUNCTIONS:
        sig=len(S); S.append([z['name'],*map(r2,z['at']),'junction',len(z['green']),0,z['green'],0,[],[]])
        for g,L,b in z['arms']:
            L=[(k,g_[k].length-b) for k in L]; m,h=approach(sig,g,L,False,lambda fw,lf:np.array(z['at'])+fw*13-lf*6.5)
            for k,_ in L: f,l=ln[k]; l[9]=[[a,t,*((2,2) if t==2 else (3,3)),*q] for a,t,_,_,*q in l[9]]
        print(z['name'],'signal',sig,S[sig][8:])
    for z in M.RINGS:
        for k in z['give']: f,l=ln[k]; l[9]=[[a,t,4,1,*q] for a,t,_,_,*q in l[9]]; dirty.add(f)
        for k in z['ring']: f,l=ln[k]; l[9]=[[a,t,0,3,*q] for a,t,_,_,*q in l[9]]; dirty.add(f)
    for z in M.CIRCUS:
        i=z['sig']; s=S[i]; s[4],s[5],s[6]=len(z['green']),1,z['green']; s[8],s[9]=[],[]; print('circus',i,s[0])
        def over(c,g):
            p,h,w,on=across(c,9); k=len(X); cross(k,p,h,w,on,i); keep.append((p,h,w)); print('   crossing',k,p.round(1).tolist(),'%.1f m'%w,[(a,round(b,1)) for a,b,_ in on])
            for sd in(1,-1):
                lf=np.array([-math.sin(h),math.cos(h)]); q=p+lf*sd*(w/2+.6)
                if not any(math.hypot(q[0]-a[1],q[1]-a[2])<2.2 for a in posts): post('signalped',q,h-sd*math.pi/2,{'id':i,'group':'p','ph':r2(wrap(h-sd*math.pi/2))})
        for g,L,c,x,*lp in z['arms']:
            L=[(k,g_[k].project(Point(c))) for k in L]; print('   arm',g,[(k,round(a,1),round(g_[k].length,1)) for k,a in L]); approach(i,g,L,False,None,*lp)
            for k,_ in L: f,l=ln[k]; l[9]=[[a,t,*((2,2) if t==2 else (3,3)),*q] for a,t,_,_,*q in l[9]]
            if x: over(x,g)
        for L,c,x in z['out']: L=[(k,g_[k].project(Point(c))) for k in L]; print('   out',[(k,round(a,1),round(g_[k].length,1)) for k,a in L]); approach(i,'x',L,False); over(x,'x')
    for a,q in M.TURN: ln[a][1][9]=[*(ln[a][1][9] or []),q]; dirty.add(ln[a][0])
    for a,_ in M.GIVE: f,l=ln[a]; l[9]=[[b,t,1,1,*q] for b,t,_,_,*q in l[9]]; dirty.add(f)
    for a,b in M.ON:
        f,l=ln[a]; q=next(q for q in l[9] if q[0]==b); q[2:4]=[0,3]; dirty.add(f)
    for a,b in M.DROP: f,l=ln[a]; l[9]=[q for q in l[9] if q[0]!=b]; dirty.add(f)
    # along the routes: where a bus meets the stop lines and crossings that changed
    for id,r in ix['routes'].items():
        B=BUS[id]; r['sig']=[a for a in r['sig'] if a[1] not in touched|old]; r['cross']=[a for a in r['cross'] if a[1] not in tx]; n0=(len(r['sig']),len(r['cross']))
        for i in touched:
            for x,y,h,g,w in S[i][9]:
                s=B.project(Point(x,y))
                if B.distance(Point(x,y))<max(2.6,w/2+.8) and math.cos(head(B,s)-h)>.8 and 0<s<B.length: r['sig'].append([dm(s),i,g])
        for i in tx:
            c=X[i]; s=B.project(Point(c[0],c[1]))
            if B.distance(Point(c[0],c[1]))<c[4]/2+.3 and abs(math.cos(head(B,s)-c[2]))>.8 and 0<s<B.length: r['cross'].append([dm(s),i])
        r['sig'].sort(); r['cross'].sort(); print(id,'signals +%d crossings +%d'%(len(r['sig'])-n0[0],len(r['cross'])-n0[1]),[a for a in r['sig'] if a[1] in touched])
    if len({i for i in old if i not in touched}): print('unused signals',old-touched)
    # where a ring is wider now: what stood at the old kerb steps back
    import net_kerbs; RB=[Polygon(p).buffer(w+3) for p,w in net_kerbs.ROUNDS]
    for f,t in T.items():
        for cx,cy,L in t['furn']:
            for a in L:
                if a[0] in('signal','signalped','belisha') or not any(p.contains(Point(a[1],a[2])) for p in RB) or v(a[1],a[2])<-.35: continue
                q=out(a[1],a[2],-.65); print('    ring: back',a[0],a[1:3],'->',[r2(c) for c in q]); a[1:3]=map(r2,q); dirty.add(f)
    # posts of what went; things in the way of what came; cars parked on the zig-zags
    CR=[Polygon([p+np.array([math.cos(h),math.sin(h)])*a+np.array([-math.sin(h),math.cos(h)])*b for a,b in((-2.,-w/2-2.6),(2.,-w/2-2.6),(2.,w/2+2.6),(-2.,w/2+2.6))]) for p,h,w in keep]; CT=STRtree(CR); PP=[(a[1],a[2]) for a in posts]; ZZ=[(p,np.array([math.cos(h),math.sin(h)]),w) for p,h,w in keep]; stat=[0,0,0]
    for f,t in T.items():
        for cx,cy,L in t['furn']:
            n=len(L); L[:]=[a for a in L if not(isinstance(a[-1],dict) and (a[0] in('signal','signalped') and a[-1].get('id') in old or a[0]=='belisha' and a[-1].get('id') in oldx))]
            for a in list(L):
                near=min((math.hypot(a[1]-x,a[2]-y) for x,y in PP),default=9); inbox=len(CT.query(Point(a[1],a[2]),'intersects'))>0 and a[0] not in('signal','signalped','belisha')
                if near<.7 or inbox:
                    k=min(keep,key=lambda q:math.hypot(a[1]-q[0][0],a[2]-q[0][1])); fw=np.array([math.cos(k[1]),math.sin(k[1])]); u=(np.array(a[1:3])-k[0])@fw; mv=(3.4 if u>=0 else -3.4)-u if a[0] in('lamp','sign','parksign','dirsign','postbox') else 0
                    q=out(a[1]+fw[0]*mv,a[2]+fw[1]*mv,min(-.45,v(a[1],a[2]))) if mv else None; ok=q and min(math.hypot(q[0]-x,q[1]-y) for x,y in PP)>.8 and not W.btree.query(Point(q).buffer(.2),'intersects').size
                    if ok: a[1],a[2]=map(r2,q); stat[1]+=1
                    else: L.remove(a); stat[0]+=1
                    print('   ','moved' if ok else 'away',a[0],a[1:3]); dirty.add(f)
            for q in list(posts):
                if cx*250<=q[1]<cx*250+250 and cy*250<=q[2]<cy*250+250: L.append(q); posts.remove(q); dirty.add(f)
            if n!=len(L): dirty.add(f)
        for cx,cy,L in t['park']:
            for a in list(L):
                x=np.array(a[:2])/10
                if a[3]==2 and any(math.hypot(x[0]-q[0],x[1]-q[1])<.3 for q in M.DRIVES): L.remove(a); stat[2]+=1; dirty.add(f); continue
                if a[3]!=2 and any(abs((x-p)@fw)<19 and abs((x-p)@np.array([-fw[1],fw[0]]))<w/2+1.5 for p,fw,w in ZZ): L.remove(a); stat[2]+=1; dirty.add(f)
    for q in posts: print('   no cell for',q)
    print('things away %d, moved %d, parked cars away %d'%tuple(stat)); save('game/data/net/index.json.gz',ix)
    for f in dirty: save(os.path.relpath(f,ROOT),T[f])
    print('cells',sorted({(int(p[0]//250),int(p[1]//250)) for p,_,_ in keep}))
if __name__=='__main__': main()
