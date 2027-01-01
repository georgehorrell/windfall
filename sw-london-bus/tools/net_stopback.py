"""net_stopback.py: stop lines a little further back, where a bus turning out of the side road swings its nose over the first car's bonnet. Last step on the net; a second run does nothing.
Hampton Hill High Street at Park Road, northbound (lane 6069, signal 15): 1.5 m, from 3.0 to 4.5 m before the middle of the crossing. R68-out turns there at 10,891 and passed the first car by .16 to .4 m."""
import json,gzip,math,os
G=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/net/')
rd=lambda f:json.load(gzip.open(G+f))
def wr(f,o):
    b=gzip.compress(json.dumps(o,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.path.exists(G+f) and os.remove(G+f); open(G+f,'wb').write(b)
BACK=[dict(tile='t_-2_-1',lane=6069,signal=15,group=1,was=363,line=(-1663.79,-119.78),by=1.5),
 dict(tile='t_2_3',lane=251,signal=55,group=1,was=64,line=(2061.96,3841.0),by=4.5),      # Kew Road into Richmond Circus: behind the cycle box (Mapillary 2574795579480963)
 dict(tile='t_-2_-1',lane=4543,signal=16,group=0,was=339,line=(-1975.94,-910.05),by=4.5)]      # High Street at Uxbridge Road, southbound: cycle box (Commons 125940879)
D=json.load(gzip.open(os.path.join(G,'../drives.json.gz')))
def there(r,s,p):
    L=D[r]['line']; d=0
    for i in range(2,len(L),2):
        d+=math.hypot(L[i]-L[i-2],L[i+1]-L[i-1])
        if d>=s: return math.dist((L[i]/10,L[i+1]/10),p)<7
    return False      # the same group may hold another line across the junction      # was: the stop on the lane before the move, in tenths
ix=rd('index.json.gz')
t=rd('t_2_3.json.gz'); l=next(l for l in t['lanes'] if l[0]==251)      # the lane into Richmond Circus began only 3.2 m before its stop line: 3.2 m more of it, along the bus's line
if l[8][:2]==[20618,38378]:
    a,b=(l[8][0]-4,l[8][1]-32); l[8]=[a,b,l[8][0]-a,l[8][1]-b,*l[8][2:]]
    for k in(10,11,12):
        for q in l[k] or []: q[-1]+=32
    wr('t_2_3.json.gz',t); print('251 begins 3.2 m further back')
for q in BACK:
    f=q['tile']+'.json.gz'; t=rd(f); l=next(l for l in t['lanes'] if l[0]==q['lane']); e=next(e for e in l[10] if e[0]==q['signal']); d=round(q['by']*10)
    if e[2]!=q['was']: print(q['lane'],'stands at',e[2]/10,': left alone'); continue
    w=min(ix['signals'][q['signal']][9],key=lambda w:math.dist(w[:2],q['line'])); assert math.dist(w[:2],q['line'])<1 and w[3]==q['group']
    e[2]-=d; w[0]=round(w[0]-q['by']*math.cos(w[2]),2); w[1]=round(w[1]-q['by']*math.sin(w[2]),2); wr(f,t); n=[]
    for r,v in ix['routes'].items():
        for x in v['sig']:
            if x[1]==q['signal'] and x[2]==q['group'] and there(r,x[0],q['line']): x[0]-=d; n.append((r,x[0]/10))
    print(q['lane'],'stops at',e[2]/10,'line',w[:2],n)
wr('index.json.gz',ix)
