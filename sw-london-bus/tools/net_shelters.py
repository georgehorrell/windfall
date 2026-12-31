"""python3 tools/net_shelters.py : which stops have a shelter, from OpenStreetMap (data/survey/osm_r68.json.gz, within the corridor of the R68) and from photographs, instead of the guess in net_bake.py. Then nature_stops.py --push and --fix, which find room for them; may be run again."""
import json,gzip,math,os
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../'); rd=lambda f:json.load(gzip.open(G+f)); F='game/data/net/index.json.gz'
X=rd(F); S=[s for s in rd('data/survey/osm_r68.json.gz')['stops'] if 'shelter' in s and s.get('letter')]
ALSO={'-299_7194':1}          # by place, dm: Mallard Place towards Teddington, by the map
# inside a bend the row at the stop stands along the kerb beside it, not along the bus: radians to turn it about the pole
TURN={('Cambridge Park','B'):.09}
for p in X['poles']:
    a=TURN.get((p[1],p[2]),0)
    if a and not p[12]:
        c,s_=math.cos(a),math.sin(a); p[5]=round(p[5]+a,3)
        for i in(6,8): x,y=p[i]-p[3],p[i+1]-p[4]; p[i],p[i+1]=round(p[3]+c*x-s_*y,2),round(p[4]+s_*x+c*y,2)
n={'put up':[],'taken away':[],'as it was':[]}
for p in X['poles']:
    q=sorted((math.hypot(s['x']/10-p[3],s['y']/10-p[4]),s['shelter']!='no') for s in S if s['letter']==p[2]); w=int(q[0][1]) if q and q[0][0]<30 else None
    for k,v in ALSO.items():
        x,y=[int(a)/10 for a in k.split('_')]
        if p[1]=='Mallard Place' and math.hypot(x-p[3],y-p[4])<20 and (p[3]-x)<8: w=v if p[2]=='ST' else w
    if w is None: continue
    n['as it was' if w==p[12] else 'put up' if w else 'taken away'].append(p[1]+' '+p[2])
    if w and not p[12]:
        p[12]=1
        if p[11]<2.55:                                      # as deep as at any other shelter; nature_stops.py takes off what there is no room for
            d=(2.6-p[11])/2; p[8],p[9],p[11]=round(p[8]-math.sin(p[5])*d,2),round(p[9]+math.cos(p[5])*d,2),2.6
    elif not w: p[12]=0
with open(G+F,'wb') as h: h.write(gzip.compress(json.dumps(X,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0))
for k,v in n.items(): print(k,len(v),', '.join(v) if k!='as it was' else '')
