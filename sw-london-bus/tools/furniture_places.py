"""Street furniture that photographs show at single spots: python3 tools/furniture_places.py      writes game/assets/furniture/places.json.gz, read by game/world/furniture.js
Inside the circles in 'clear' the guesses of the net give way (all but the kinds in 'keep'). Items as in the net: kind, x, y, way it faces, more. Independent of the net bake, so a new net keeps it."""
import gzip,json,os,sys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from net_common import ROOT
G=dict(style='dark',height=10)
PLACES={'1_-1':dict(clear=[[431,-130,27],[409,-146,9]],keep=['signal','signalped','wheelie'],items=[     # the crossroads in Teddington; positions from photographs, good to one or two metres
 ['board',423.9,-127.4,.35,dict(art='arms',w=1.3,t=.95,b=.32,inset=.5,top=.12)],
 ['board',430.6,-150.1,1.05,dict(art='arts',w=1.25,t=1.25,b=1.25,inset=.0,top=.05)],['board',429.2,-150.2,2.05,dict(art='arts',w=1.25,t=1.25,b=1.25,inset=.0,top=.05)],
 ['board',427.2,-148.05,1.6,dict(art='banner',w=1.8,t=.8,b=.45,n=0)],
 ['board',398.6,-152.9,-2.34,dict(art='map',w=1.1,t=1.3,b=1.95,inset=.4)],['board',409.9,-143.0,-2.34,dict(art='cycle',w=.5,t=.5,b=2.15,n=1)],
 ['board',380.6,-171.2,-.85,dict(art='notices',w=1.35,t=.95,b=.85)],['board',429.9,-138.5,.7,dict(art='finger',text='Teddington Lock',w=.95,t=.2,b=3.0,n=0,strip=1)],
 ['lamp',429.8,-138.7,-.2,G],['lamp',433.6,-147.5,1.6,G],['lamp',438.3,-112.8,-1.2,G],['lamp',420.0,-119.2,.64,G],['lamp',411.6,-154.9,2.42,G],
 ['bollard',431.0,-134.9,.9,dict(style='lit')],['bollard',436.1,-141.9,-1.04,dict(style='lit')],['sign',426.3,-140.5,-2.34,dict(type='noentry')],
 ['cabinet',429.8,-147.9,1.57,dict(size=2)],['cabinet',423.9,-107.5,-2.5,dict(size=1)],['cabinet',415.3,-112.6,.64,dict(size=1)],['cabinet',412.6,-108.4,.64,dict(size=0)],
 ['postboxWall',433.4,-113.12,-1.55,{}],['bin',424.6,-148.4,1.9,{}],
 ['nameplate',429.4,-112.5,-2.1,dict(text='Manor Road',post=True,code='TW11')],['nameplate',416.8,-114.9,.64,dict(text='Manor Road',post=True,code='TW11')],['nameplate',443.9,-123.6,2.9,dict(text='Ferry Road',post=True,code='TW11')],
 ['nameplate',421.6,-131.1,-.75,dict(text='Ferry Road',post=True,code='TW11')],['nameplate',434.6,-147.9,1.3,dict(text='Kingston Road',post=True,code='TW11')]])}
if __name__=='__main__':
    p=os.path.join(ROOT,'game/assets/furniture/places.json.gz')
    with open(p,'wb') as f: f.write(gzip.compress(json.dumps(PLACES,separators=(',',':')).encode(),9,mtime=0))
    print(p,os.path.getsize(p))
