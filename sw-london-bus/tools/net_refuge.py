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
