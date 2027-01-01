# bollards read from photos, and lamps that would stand in a bay read from photos: put back on the footway behind it. Runs after net_pole.py.
import json,gzip,os,math
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','game/data/net/')
MOVE=[('t_2_4',2843.29,4143.87,3.5)]      # bus stand by Manor Circus; metres further from the road
for t,x,y,m in MOVE:
    f=G+t+'.json.gz'; d=json.load(gzip.open(f)); n=0
    for c in d['furn']:
        for r in c[2]:
            if r[0]=='lamp' and abs(r[1]-x)<.02 and abs(r[2]-y)<.02: r[1]=round(x-math.cos(r[3])*m,2); r[2]=round(y-math.sin(r[3])*m,2); n+=1; print('lamp',r)
    if n: open(f,'wb').write(gzip.compress(json.dumps(d,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0))
# black bollards behind the footway: east corner of Sheendale Road (Mapillary 723895370022249; places good to about a metre)
ADD=[('t_2_4',2578.0,4005.0),('t_2_4',2579.7,4002.0),('t_2_3',2581.4,3999.0),
     ('t_3_4',3159.5,4183.0),('t_3_4',3160.6,4184.7),('t_3_4',3163.8,4185.2),('t_3_4',3166.9,4185.5),('t_3_4',3171.3,4184.4),('t_3_4',3165.3,4181.9)]      # round the corner by the fire station (Mapillary 1759945277931581)
for t in sorted({a[0] for a in ADD}):
    f=G+t+'.json.gz'; d=json.load(gzip.open(f)); n=0
    for _,x,y in (a for a in ADD if a[0]==t):
        c=next((c for c in d['furn'] if c[0]==math.floor(x/250) and c[1]==math.floor(y/250)),None)
        if c is None: c=[math.floor(x/250),math.floor(y/250),[]]; d['furn'].append(c)
        if not any(r[0]=='bollard' and abs(r[1]-x)+abs(r[2]-y)<.3 for r in c[2]): c[2].append(['bollard',x,y,0,{'style':'black'}]); n+=1
    if n: open(f,'wb').write(gzip.compress(json.dumps(d,separators=(',',':'),ensure_ascii=False).encode(),9,mtime=0)); print(t,n,'bollards')
