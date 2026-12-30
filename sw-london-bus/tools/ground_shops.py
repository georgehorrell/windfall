"""python3 tools/ground_shops.py shop_list.json : paving from the shop wall to the kerb, and houses that lost their shopfront and get a garden again.
Never less than 1.5 m: only garden and yard are paved, so a kerb or road that is nearer stays. Input: list of the buildings survey (front x0,y0,x1,y1, out = outward normal, kerb = metres to the kerb); output tools/survey/ground_shops.json.gz {shops:[x0,y0,x1,y1,nx,ny,kerb], houses:[x,y]} in world metres."""
import json,gzip,os,sys
d=json.load(open(sys.argv[1])); o={'shops':[[*s['front'],*s['out'],max(1.5,s['kerb'])] for s in d['shops']],'houses':[[h['x'],h['y']] for h in d['houses_again']]}
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'survey/ground_shops.json.gz'),'wb') as f: f.write(gzip.compress(json.dumps(o,separators=(',',':')).encode(),9,mtime=0))
print({k:len(v) for k,v in o.items()})
