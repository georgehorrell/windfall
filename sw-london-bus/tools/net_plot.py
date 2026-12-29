"""Look at the net bake from above: python3 tools/net_plot.py out.png x0 y0 x1 y1 [px] [route]   (metres)"""
import sys
from net_common import *
from net_drives import *
def draw(W,b,px=1500,ids=None,net=True):
    p=Plot(*b,px); bb=box(*b); p.poly(road(W,b),(120,122,126)); W.buildings()
    for i in W.btree.query(bb): p.poly(W._b[i],(205,165,130))
    D=load('game/data/drives.json.gz')
    for id in ids or D:
        if id not in D: continue
        q=xy(D[id]['line'])
        if not LineString(q).intersects(bb): continue
        Q,_=resample(q); H=sweep(Q); In=lambda a:(a[:,0]>b[0])&(a[:,0]<b[2])&(a[:,1]>b[1])&(a[:,1]<b[3]); k=np.where(In(Q))[0]
        if ids:
            X,Y,_=body(Q,H)
            for i in k[::1]: p.line(np.c_[X[i][[0,6,13,7,0]],Y[i][[0,6,13,7,0]]],(80,160,255,60),1)
        for i in k[::12]: p.arrow(*Q[i],H[i],(255,60,60) if id.endswith('in') else (60,60,255),3)
        p.line(Q[k[0]:k[-1]+1],(255,90,90) if id.endswith('in') else (90,90,255),1)
        for j,s in enumerate(D[id]['stops']):
            z=LineString(Q).interpolate(s/10); st=W.routes[id]['stops'][j]
            if bb.contains(z): p.dot(z.x,z.y,(255,255,0),4); p.line([(z.x,z.y),(st[2]/10,st[3]/10)],(255,0,0)); p.dot(st[2]/10,st[3]/10,(255,0,0),4)
    return p
def layers(p,b,label=True):
    """everything in game/data/net on top"""
    ix=load('game/data/net/index.json.gz'); T=ix['tile']; A={}; In=lambda x,y:b[0]<x<b[2] and b[1]<y<b[3]; f=lambda x,y,h,L,W:[(x+math.cos(h)*a*L/2-math.sin(h)*c*W/2,y+math.sin(h)*a*L/2+math.cos(h)*c*W/2) for a,c in((1,1),(1,-1),(-1,-1),(-1,1))]
    C={'lamp':(255,150,0),'signal':(220,0,0),'signalped':(150,0,0),'belisha':(255,190,0),'bin':(20,20,20),'cabinet':(0,110,50),'postbox':(230,0,40),'phone':(200,0,90),'bench':(120,70,20),'nameplate':(0,0,200),'dirsign':(0,140,60),'speed':(255,0,120),'guardrail':(90,90,90),'bollard':(40,40,40),'cyclestand':(0,120,160),'parksign':(0,60,255),'wheelie':(60,120,60),'sign':(200,0,200)}
    ts=[load(f'game/data/net/t_{k}.json.gz') for k in ix['tiles'] if box(int(k.split('_')[0])*T-400,int(k.split('_')[1])*T-400,int(k.split('_')[0])*T+T+400,int(k.split('_')[1])*T+T+400).intersects(box(*b))]
    for t in ts:
        for l in t['lanes']:
            q=np.cumsum(np.array(l[8],float).reshape(-1,2),0)/10; A[l[0]]=(q,l)
    for q,l in A.values():
        if not LineString(q).intersects(box(*b)): continue
        c=(255,240,120) if l[5]&2 else (160,235,255); p.line(q,c,1); k=len(q)//2; h=math.atan2(*(q[k]-q[k-1])[::-1]); m=(q[k]+q[k-1])/2; p.arrow(*m,h,c,2.4)
        for n,tn,y,pr in l[9]:
            if n in A: r=A[n][0]; p.line([q[-1],r[0]],[(200,255,200),(255,160,160),(255,200,80),(255,120,255),(120,255,255)][y],1)
    for t in ts:
        for cx,cy,it in t['park']:
            for x,y,h,k,L in it:
                if In(x/10,y/10): p.d.polygon(p.t(f(x/10,y/10,h,L/10,1.8)),fill=(120,80,220) if k==0 else (90,140,220))
        for cx,cy,it in t['furn']:
            for o in it:
                k,x,y,h=o[:4]; e=o[4] if len(o)>4 else {}
                if In(x,y):
                    p.dot(x,y,C.get(k,(0,0,0)),3); p.line([(x,y),(x+math.cos(h)*1.6,y+math.sin(h)*1.6)],C.get(k,(0,0,0)))
                    if label and p.s>3.5:
                        if k=='nameplate': p.text(x,y,e['text'],(0,0,160),10)
                        if k=='dirsign': p.text(x,y,' '.join(f'{a}:{q}' for q,a in e['lines']),(0,100,40),10)
                        if k in('speed','sign'): p.text(x,y,e.get('mph') or e['type'],(180,0,100),9)
    for x,y,h,w,L,sg,_ in ix['crossings']:
        if In(x,y): p.d.polygon(p.t(f(x,y,h,w,L)),fill=(255,255,255,190) if not sg else (190,255,190,170))
    for S in ix['signals']:
        for x,y,h,g,w in S[9]:
            if In(x,y): c=[(255,0,0),(0,200,0),(0,120,255),(255,0,255)][g%4]; p.line([(x-math.sin(h)*w/2,y+math.cos(h)*w/2),(x+math.sin(h)*w/2,y-math.cos(h)*w/2)],c,4); p.arrow(x,y,h,c,3)
        for x,y,h,g,fl in S[8]:
            if In(x,y): p.dot(x,y,[(255,0,0),(0,200,0),(0,120,255),(255,0,255)][g%4],5)
    for q in ix['poles']:
        k,nm,le,x,y,h,fx,fy,wx,wy,L,W,sh,cg=q
        if In(x,y): p.d.polygon(p.t(f(wx,wy,h,L,W)),fill=(255,230,0,160) if sh else (255,250,170,160)); p.dot(fx,fy,(255,0,0),5); p.text(fx,fy,nm+' '+le,(150,0,0),12)
if __name__=='__main__':
    import pickle; W=World(); junctions(W); pt=load('game/data/net/patch.json.gz'); [ (W.spoly.append(Polygon(xy(q)).buffer(0))) for q in pt]; W.stree=STRtree(W.spoly); a=sys.argv; b=tuple(map(float,a[2:6])); p=draw(W,b,int(a[6]) if len(a)>6 else 1500,a[7].split(',') if len(a)>7 and a[7]!='-' else None)
    if a[-1]!='bare' and os.path.exists(os.path.join(ROOT,'game/data/net/index.json.gz')): layers(p,b)
    p.im.save(a[1])
