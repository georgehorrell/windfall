# Richmond Station stop D: the post 5 cm further from the kerb, so that it clears the bus by 50 cm. Runs after net_superstore.py.
import json,gzip,os
F=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','game/data/net/index.json.gz')
d=json.load(gzip.open(F)); p=next(p for p in d['poles'] if p[0]=='19619_37025')
if (p[6],p[7])==(1960.95,3701.39):
    p[6],p[7]=1961.0,3701.37
    with open(F,'wb') as f: f.write(gzip.compress(json.dumps(d,separators=(',',':')).encode(),9,mtime=0))
print('pole',p[6],p[7])
