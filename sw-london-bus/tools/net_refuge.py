"""net_refuge.py: lit bollards on two refuges that net_kerbs.py lays (KartaView 2019): the zebra west of the roundabout in Teddington, and Hampton Road before Bushy Park Gardens. Late step on the net; a second run does nothing."""
import json,gzip,os
D=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'game/data/net/')
for tile,L in(('t_-1_-1',((-274.1,-390.05,.71),(-268.65,-385.35,.71))),('t_-2_-1',((-1312.41,-239.31,-0.43),(-1307.4,-241.59,-0.43),(-1991.95,-918.29,-.275))),('t_-1_-1',((-885.55,-109.46,2.32),(-880.65,-114.72,2.32))),('t_6_3',((6009.85,3937.5,.95),(6003.75,3929.0,.95)))):
    P=D+tile+'.json.gz'; t=json.load(gzip.open(P)); n=0
    for x,y,h in L:
        e=next(e for e in t['furn'] if e[0]==int(x//250) and e[1]==int(y//250))
        if not any(f[0]=='bollard' and abs(f[1]-x)+abs(f[2]-y)<.1 for f in e[2]): e[2].append(['bollard',x,y,h,{'style':'lit'}]); n+=1
    if n: b=gzip.compress(json.dumps(t,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.remove(P); open(P,'wb').write(b)
    print(tile,'added',n)
# the zebra in Stanley Road, Teddington (KartaView 518618281): a beacon on the far half of the refuge, and a lit bollard on the left footway
P=D+'t_-1_-1.json.gz'; t=json.load(gzip.open(P)); n=0
for f in(['belisha',-881.4,-113.75,.75,{'id':176}],['bollard',-882.05,-106.55,2.32,{'style':'lit'}]):
    e=next(e for e in t['furn'] if e[0]==int(f[1]//250) and e[1]==int(f[2]//250))
    if not any(q[0]==f[0] and abs(q[1]-f[1])+abs(q[2]-f[2])<.1 for q in e[2]): e[2].append(f); n+=1
if n: b=gzip.compress(json.dumps(t,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.remove(P); open(P,'wb').write(b)
print('Stanley Road added',n)
# the push-button post on the corner at signal 17: .12 m further from the kerb, half a metre clear of the body of the 285
P=D+'t_0_-1.json.gz'; t=json.load(gzip.open(P)); m=[f for e in t['furn'] for f in e[2] if f[0]=='signalped' and abs(f[1]-636.11)+abs(f[2]+731.03)<.01]
for f in m: f[1]=635.99
if m: b=gzip.compress(json.dumps(t,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0); os.remove(P); open(P,'wb').write(b)
print('signal 17 post moved',len(m))
