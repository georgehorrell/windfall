"""net_thames.py: Thames Street, Hampton, just west of Church Street (no bus runs there; seen from the turn): a refuge in two small islands with a lit bollard each (Commons 201224898, Mapillary 1755547942267582, 1893424664670085). Their place is worked out from the first photograph by the front of the white house, good to about half a metre. Kerbs: net_kerbs.py (THAMES_ST).
Adds the bollards and leads lanes 3628 and 3629 past the islands. Late step on the net; a second run does nothing."""
import json,gzip,os
import numpy as np
P=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/net/t_-3_-2.json.gz'); t=json.load(gzip.open(P)); n=0
for x,y in((-2071.5,-1937.75),(-2068.2,-1938.0)):
    e=next(e for e in t['furn'] if e[0]==int(x//250) and e[1]==int(y//250))
    if not any(f[0]=='bollard' and abs(f[1]-x)+abs(f[2]-y)<.1 for f in e[2]): e[2].append(['bollard',x,y,3.056,{'style':'lit'}]); n+=1
def put(l,p): z=np.round(np.array(p)*10).astype(int); l[8]=[int(v) for v in np.r_[z[:1],np.diff(z,axis=0)].ravel()]
l=next(l for l in t['lanes'] if l[0]==3629); p=(np.cumsum(np.array(l[8]).reshape(-1,2),axis=0)/10).tolist()
if abs(p[1][0]+2067.6)+abs(p[1][1]+1940.1)<.05: assert not any(l[10:13]); p[1:2]=[[-2067.6,-1940.3],[-2074.,-1939.7],[-2086.,-1938.4]]; put(l,p); n+=1
if any(l[0]==3628 and len(l[8])!=0 and not any(abs(q+2077.)<.05 for q in (np.cumsum(np.array(l[8]).reshape(-1,2),axis=0)/10)[:,0]) for l in t['lanes']):
    l=next(l for l in t['lanes'] if l[0]==3628); assert not any(l[10:13]); p=(np.cumsum(np.array(l[8]).reshape(-1,2),axis=0)/10).tolist(); i=next(i for i,q in enumerate(p) if abs(q[0]+2067.2)<.05)
    p[i:i+2]=[[-2084.,-1934.9],[-2077.,-1935.2],[-2064.5,-1936.3],[-2060.,-1937.1]]; put(l,p); n+=1
if n:
    b=gzip.compress(json.dumps(t,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.remove(P); open(P,'wb').write(b)
print('Thames Street changes',n)
